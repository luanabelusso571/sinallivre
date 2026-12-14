/*
 * ZapNick LoRa Bridge — Firmware v1.0
 * Placas compatíveis: LilyGO TTGO LoRa32 (V1/V2/V2.1), Heltec WiFi LoRa 32 V2,
 * ou ESP32 comum + módulo SX1276/RFM95 (915 MHz - Faixa ISM Brasil).
 *
 * Conexão com o ZapNick (Web/PWA/App):
 *  - Bluetooth BLE (Nordic UART Service) -> Celular Chrome/PWA ou PC
 *  - Cabo USB Serial (115200 baud)       -> PC / Notebook
 *
 * Bibliotecas necessárias na Arduino IDE:
 *  - Placa: "esp32" por Espressif Systems (Gerenciador de Placas)
 *  - Biblioteca: "LoRa" por Sandeep Mistry (Gerenciador de Bibliotecas)
 */

#include <SPI.h>
#include <LoRa.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>

// =====================================================================
// 1. SELEÇÃO DE PINOS DA PLACA (comente/descomente conforme sua placa)
// =====================================================================
#define PLACA_TTGO_HELTEC_V2   // Padrão LilyGO TTGO LoRa32 e Heltec V2
// #define PLACA_ESP32_GENERICA // Descomente se usar ESP32 DevKit + módulo SX1276 solto

#if defined(PLACA_TTGO_HELTEC_V2)
  #define LORA_SCK   5
  #define LORA_MISO  19
  #define LORA_MOSI  27
  #define LORA_SS    18
  #define LORA_RST   14
  #define LORA_DIO0  26
  #define LED_PIN    25
#elif defined(PLACA_ESP32_GENERICA)
  #define LORA_SCK   18
  #define LORA_MISO  19
  #define LORA_MOSI  23
  #define LORA_SS    5
  #define LORA_RST   14
  #define LORA_DIO0  2
  #define LED_PIN    2
#endif

// =====================================================================
// 2. CONFIGURAÇÕES DE RÁDIO LORA (BRASIL - ANATEL 915 MHz)
// =====================================================================
#define LORA_FREQ      915E6   // 915 MHz (faixa livre no Brasil)
#define LORA_SYNC_WORD 0x5A    // 'Z' de ZapNick (isola de outras redes LoRa)
#define LORA_SF        10      // Spreading Factor 7..12 (10 = ótimo alcance + velocidade)
#define LORA_TX_POWER  20      // Potência máxima (20 dBm) — SEMPRE conecte a antena antes de ligar!
#define MAX_MSG_LEN    180

// UUIDs Nordic UART Service (idênticos ao app.js do ZapNick)
#define BLE_NAME "ZapNick-LoRa"
#define NUS_SVC  "6e400001-b5a3-f393-e0a9-e50e24dcca9e"
#define NUS_TX   "6e400002-b5a3-f393-e0a9-e50e24dcca9e"
#define NUS_RX   "6e400003-b5a3-f393-e0a9-e50e24dcca9e"

// =====================================================================
// 3. VARIÁVEIS DE ESTADO E SINCRONIZAÇÃO
// =====================================================================
BLECharacteristic *pRxChar = nullptr;
bool bleConnected = false;
bool prevBleConnected = false;

String bleRxBuffer = "";
String usbRxBuffer = "";
portMUX_TYPE bleMux = portMUX_INITIALIZER_UNLOCKED;

unsigned long txCount = 0;
unsigned long rxCount = 0;

void piscarLed(int vezes, int ms = 60) {
  for (int i = 0; i < vezes; i++) {
    digitalWrite(LED_PIN, HIGH);
    delay(ms);
    digitalWrite(LED_PIN, LOW);
    if (i + 1 < vezes) delay(ms);
  }
}

// Envia texto da placa para o ZapNick (via USB e via BLE)
void enviarParaApp(const String &linha) {
  String out = linha;
  out.trim();
  if (out.isEmpty()) return;
  out += "\n";

  // 1. Saída USB Serial
  Serial.print(out);

  // 2. Saída Bluetooth BLE (fragmentada em blocos de 20 bytes)
  if (bleConnected && pRxChar != nullptr) {
    const size_t total = out.length();
    for (size_t i = 0; i < total; i += 20) {
      size_t len = (total - i < 20) ? (total - i) : 20;
      pRxChar->setValue((uint8_t *)(out.c_str() + i), len);
      pRxChar->notify();
      delay(12);
    }
  }
}

// Transmite pacote pelo rádio LoRa ou responde comandos locais
void processarSaida(String msg) {
  msg.trim();
  if (msg.isEmpty()) return;

  // Comando local para testar a placa sozinha (digite /status no ZapNick)
  if (msg.equalsIgnoreCase("/status") || msg.endsWith(": /status")) {
    enviarParaApp("[OK] ZapNick LoRa 915MHz | SF" + String(LORA_SF) +
                  " | Enviadas: " + String(txCount) +
                  " | Recebidas: " + String(rxCount));
    piscarLed(2, 50);
    return;
  }

  if (msg.length() > MAX_MSG_LEN) {
    msg = msg.substring(0, MAX_MSG_LEN);
  }

  LoRa.idle();
  LoRa.beginPacket();
  LoRa.print(msg);
  LoRa.endPacket();
  LoRa.receive(); // Volta imediatamente para modo escuta

  txCount++;
  piscarLed(1, 50);
}

// Callbacks BLE (executam em tarefa separada do FreeRTOS)
class ZapNickServerCB : public BLEServerCallbacks {
  void onConnect(BLEServer *srv) override {
    bleConnected = true;
  }
  void onDisconnect(BLEServer *srv) override {
    bleConnected = false;
  }
};

class ZapNickTxCB : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *c) override {
    String val = String(c->getValue().c_str());
    if (val.isEmpty()) return;

    portENTER_CRITICAL(&bleMux);
    if (bleRxBuffer.length() + val.length() < 512) {
      bleRxBuffer += val;
    }
    portEXIT_CRITICAL(&bleMux);
  }
};

void iniciarBLE() {
  BLEDevice::init(BLE_NAME);
  BLEServer *server = BLEDevice::createServer();
  server->setCallbacks(new ZapNickServerCB());

  BLEService *service = server->createService(NUS_SVC);

  pRxChar = service->createCharacteristic(
    NUS_RX,
    BLECharacteristic::PROPERTY_NOTIFY
  );
  pRxChar->addDescriptor(new BLE2902());

  BLECharacteristic *txChar = service->createCharacteristic(
    NUS_TX,
    BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR
  );
  txChar->setCallbacks(new ZapNickTxCB());

  service->start();

  BLEAdvertising *adv = BLEDevice::getAdvertising();
  adv->addServiceUUID(NUS_SVC);
  adv->setScanResponse(true);
  adv->setMinPreferred(0x06);
  BLEDevice::startAdvertising();
}

void setup() {
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  Serial.begin(115200);
  delay(300);

  // Inicializa barramento SPI e chip LoRa
  SPI.begin(LORA_SCK, LORA_MISO, LORA_MOSI, LORA_SS);
  LoRa.setPins(LORA_SS, LORA_RST, LORA_DIO0);

  if (!LoRa.begin(LORA_FREQ)) {
    Serial.println("[ERRO] Chip LoRa nao encontrado. Verifique os pinos SPI.");
    while (true) {
      piscarLed(3, 120);
      delay(1000);
    }
  }

  LoRa.setSyncWord(LORA_SYNC_WORD);
  LoRa.setSpreadingFactor(LORA_SF);
  LoRa.setSignalBandwidth(125E3);
  LoRa.setCodingRate4(5);
  LoRa.setTxPower(LORA_TX_POWER);
  LoRa.enableCrc();
  LoRa.receive();

  iniciarBLE();
  piscarLed(2, 100);
}

void loop() {
  // 1. Reanuncia BLE automaticamente quando um celular desconecta
  if (!bleConnected && prevBleConnected) {
    delay(300);
    BLEDevice::startAdvertising();
    prevBleConnected = false;
  }
  if (bleConnected && !prevBleConnected) {
    prevBleConnected = true;
  }

  // 2. Leitura não-bloqueante da porta USB Serial
  while (Serial.available()) {
    char ch = (char)Serial.read();
    if (ch == '\n' || ch == '\r') {
      if (!usbRxBuffer.isEmpty()) {
        String linha = usbRxBuffer;
        usbRxBuffer = "";
        processarSaida(linha);
      }
    } else if (usbRxBuffer.length() < MAX_MSG_LEN) {
      usbRxBuffer += ch;
    }
  }

  // 3. Processa mensagens recebidas do app via Bluetooth BLE
  String linhaBle = "";
  portENTER_CRITICAL(&bleMux);
  int nl = bleRxBuffer.indexOf('\n');
  if (nl >= 0) {
    linhaBle = bleRxBuffer.substring(0, nl);
    bleRxBuffer.remove(0, nl + 1);
  }
  portEXIT_CRITICAL(&bleMux);

  if (!linhaBle.isEmpty()) {
    processarSaida(linhaBle);
  }

  // 4. Escuta pacotes chegando pelo ar de outras placas LoRa distantes
  int packetSize = LoRa.parsePacket();
  if (packetSize > 0) {
    String recebido = "";
    while (LoRa.available() && recebido.length() < MAX_MSG_LEN) {
      recebido += (char)LoRa.read();
    }
    recebido.trim();

    if (!recebido.isEmpty()) {
      rxCount++;
      int rssi = LoRa.packetRssi();
      enviarParaApp(recebido + " (" + String(rssi) + " dBm)");
      piscarLed(2, 40);
    }
  }
}
