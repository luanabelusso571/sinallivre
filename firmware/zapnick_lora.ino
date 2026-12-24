/* ==========================================================================
   ZapNick LoRa Bridge experimental (ESP32 + SX127x + USB Serial + BLE)
   ========================================================================== */
#include <Arduino.h>
#include <SPI.h>
#include <LoRa.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>

#define LORA_SCK   5
#define LORA_MISO  19
#define LORA_MOSI  27
#define LORA_SS    18
#define LORA_RST   14
#define LORA_DIO0  26
#define LORA_BAND  915E6  // Exemplo: não implica permissão para uso em qualquer região.
#define ZAPNICK_RF_AUTHORIZED 0  // Somente habilite após confirmar as regras locais e a placa.
#define MAX_PACKET_BYTES 180

#define SERVICE_UUID           "6e400001-b5a3-f393-e0a9-e50e24dcca9e"
#define CHARACTERISTIC_UUID_RX "6e400002-b5a3-f393-e0a9-e50e24dcca9e"
#define CHARACTERISTIC_UUID_TX "6e400003-b5a3-f393-e0a9-e50e24dcca9e"

BLEServer *pServer = nullptr;
BLECharacteristic *pTxCharacteristic = nullptr;
bool bleConnected = false;
bool loraReady = false;
String serialBuffer = "";
bool serialOverflow = false;
QueueHandle_t transmitQueue = nullptr;

struct RadioPacket {
  char text[MAX_PACKET_BYTES + 1];
};

void sendToApp(const String &line) {
  String msg = line;
  msg.trim();
  if (msg.length() == 0) return;

  Serial.println(msg);

  if (bleConnected && pTxCharacteristic != nullptr) {
    String payload = msg + "\n";
    for (size_t offset = 0; offset < payload.length(); offset += 20) {
      size_t count = min((size_t)20, payload.length() - offset);
      pTxCharacteristic->setValue((uint8_t *)payload.c_str() + offset, count);
      pTxCharacteristic->notify();
    }
  }
}

void queueLoRa(const String &packet) {
  String clean = packet;
  clean.trim();
  if (clean.length() == 0) return;
  if (!loraReady || !ZAPNICK_RF_AUTHORIZED) {
    sendToApp("[ERRO] Radio indisponivel ou transmissao nao autorizada; nao enviado.");
    return;
  }
  if (clean.length() > MAX_PACKET_BYTES) {
    sendToApp("[ERRO] Mensagem longa demais; nao enviada.");
    return;
  }
  RadioPacket queued = {};
  clean.toCharArray(queued.text, sizeof(queued.text));
  if (transmitQueue == nullptr || xQueueSend(transmitQueue, &queued, 0) != pdTRUE)
    sendToApp("[ERRO] Fila ocupada; mensagem nao enviada.");
}

void broadcastLoRa(const RadioPacket &packet) {
  if (!LoRa.beginPacket()) {
    sendToApp("[ERRO] Nao foi possivel iniciar a transmissao.");
    return;
  }
  const size_t length = strlen(packet.text);
  const size_t written = LoRa.write((const uint8_t *)packet.text, length);
  const int result = LoRa.endPacket();
  if (written != length || result != 1) sendToApp("[ERRO] Falha na transmissao.");
  else sendToApp("[RADIO] Transmitido pela placa; entrega nao confirmada.");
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
      queueLoRa(String(rxValue.c_str()));
    }
  }
};

void setup() {
  Serial.begin(115200);
  delay(200);
  transmitQueue = xQueueCreate(4, sizeof(RadioPacket));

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

  sendToApp(loraReady ? "Radio inicializado; confirme as regras locais." : "Radio LoRa nao inicializado.");
}

void loop() {
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\n' || c == '\r') {
      if (serialOverflow) sendToApp("[ERRO] Mensagem longa demais; nao enviada.");
      else if (serialBuffer.length() > 0) queueLoRa(serialBuffer);
      serialBuffer = "";
      serialOverflow = false;
    } else if (!serialOverflow) {
      serialBuffer += c;
      if (serialBuffer.length() > MAX_PACKET_BYTES) {
        serialBuffer = "";
        serialOverflow = true;
      }
    }
  }

  RadioPacket queued;
  if (transmitQueue != nullptr && xQueueReceive(transmitQueue, &queued, 0) == pdTRUE) {
    broadcastLoRa(queued);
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
