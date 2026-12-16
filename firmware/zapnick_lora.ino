/* ==========================================================================
   ZapNick LoRa Bridge (ESP32 + SX1276/SX1262 + USB-C Serial + Bluetooth BLE)
   ========================================================================== */
#include <Arduino.h>
#include <SPI.h>
#include <LoRa.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>

#define LORA_SCK   5
#define LORA_MISO  19
#define LORA_MOSI  27
#define LORA_SS    18
#define LORA_RST   14
#define LORA_DIO0  26
#define LORA_BAND  915E6  // Brasil: 915 MHz

#define SERVICE_UUID           "6e400001-b5a3-f393-e0a9-e50e24dcca9e"
#define CHARACTERISTIC_UUID_RX "6e400002-b5a3-f393-e0a9-e50e24dcca9e"
#define CHARACTERISTIC_UUID_TX "6e400003-b5a3-f393-e0a9-e50e24dcca9e"

BLEServer *pServer = nullptr;
BLECharacteristic *pTxCharacteristic = nullptr;
bool bleConnected = false;
bool loraReady = false;
String serialBuffer = "";

void sendToApp(const String &line) {
  String msg = line;
  msg.trim();
  if (msg.length() == 0) return;

  Serial.println(msg);

  if (bleConnected && pTxCharacteristic != nullptr) {
    String payload = msg + "\n";
    pTxCharacteristic->setValue((uint8_t *)payload.c_str(), payload.length());
    pTxCharacteristic->notify();
  }
}

void broadcastLoRa(const String &packet) {
  String clean = packet;
  clean.trim();
  if (clean.length() == 0) return;

  if (loraReady) {
    LoRa.beginPacket();
    LoRa.print(clean);
    LoRa.endPacket();
  } else {
    sendToApp("[ESP32-LOCAL] " + clean);
  }
}

class ServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer *server) override {
    bleConnected = true;
  }
  void onDisconnect(BLEServer *server) override {
    bleConnected = false;
    server->getAdvertising()->start();
  }
};

class RxCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *characteristic) override {
    std::string rxValue = characteristic->getValue();
    if (!rxValue.empty()) {
      broadcastLoRa(String(rxValue.c_str()));
    }
  }
};

void setup() {
  Serial.begin(115200);
  delay(200);

  SPI.begin(LORA_SCK, LORA_MISO, LORA_MOSI, LORA_SS);
  LoRa.setPins(LORA_SS, LORA_RST, LORA_DIO0);
  if (LoRa.begin(LORA_BAND)) {
    LoRa.setSpreadingFactor(9);
    LoRa.setSignalBandwidth(125E3);
    LoRa.enableCrc();
    loraReady = true;
  }

  BLEDevice::init("ZapNick-LoRa");
  pServer = BLEDevice::createServer();
  pServer->setCallbacks(new ServerCallbacks());

  BLEService *pService = pServer->createService(SERVICE_UUID);
  pTxCharacteristic = pService->createCharacteristic(
    CHARACTERISTIC_UUID_TX,
    BLECharacteristic::PROPERTY_NOTIFY
  );
  pTxCharacteristic->addDescriptor(new BLE2902());

  BLECharacteristic *pRxCharacteristic = pService->createCharacteristic(
    CHARACTERISTIC_UUID_RX,
    BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR
  );
  pRxCharacteristic->setCallbacks(new RxCallbacks());

  pService->start();
  pServer->getAdvertising()->start();

  sendToApp(loraReady ? "ZapNick LoRa 915MHz pronto!" : "ZapNick ESP32 BLE/USB pronto (sem radio LoRa)");
}

void loop() {
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\n' || c == '\r') {
      if (serialBuffer.length() > 0) {
        broadcastLoRa(serialBuffer);
        serialBuffer = "";
      }
    } else {
      serialBuffer += c;
      if (serialBuffer.length() > 512) {
        broadcastLoRa(serialBuffer);
        serialBuffer = "";
      }
    }
  }

  if (loraReady) {
    int packetSize = LoRa.parsePacket();
    if (packetSize > 0) {
      String received = "";
      while (LoRa.available()) {
        received += (char)LoRa.read();
      }
      if (received.length() > 0) {
        sendToApp(received);
      }
    }
  }

  delay(10);
}
