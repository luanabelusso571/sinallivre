/* ZapNick — Módulo VIP para Placas LoRa (BLE + USB Serial) */
(function initZapNickLoraVip() {
  const NUS_SVC = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
  const NUS_TX  = "6e400002-b5a3-f393-e0a9-e50e24dcca9e";
  const NUS_RX  = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";

  let bleDev = null, bleTx = null, serialPort = null, serialWriter = null, serialReader = null;
  let rxBuf = "";

  const vipPad = document.querySelector("#view-vip .pad");
  if (!vipPad) return;

  const card = document.createElement("div");
  card.className = "card col";
  card.innerHTML = `
    <div class="row between">
      <strong style="font-size:.9rem">📻 Placa LoRa Longa Distância (VIP)</strong>
      <span id="lora-st" class="code">Desconectada</span>
    </div>
    <p style="font-size:.76rem;color:var(--sub)">
      Exclusivo para assinantes VIP. Conecte uma placa <b>ESP32 LoRa 915 MHz</b> via Bluetooth (Chrome/PWA) ou cabo USB (PC) para conversar a quilômetros sem internet.
    </p>
    <div class="row">
      <input type="text" id="vip-key-in" class="in" style="text-transform:uppercase" maxlength="24" placeholder="Chave VIP comprada (ex.: VIP-9X4K2)" />
      <button type="button" class="btn b-y" id="btn-vip-key">Ativar VIP</button>
    </div>
    <div id="lora-controls" class="col" style="display:none">
      <div class="row wrap">
        <button type="button" class="btn b-b" id="btn-lora-ble">📶 Conectar Placa (BLE)</button>
        <button type="button" class="btn b-g" id="btn-lora-usb">🔌 Conectar via USB</button>
        <button type="button" class="btn b-r" id="btn-lora-off" style="display:none">Desconectar</button>
      </div>
      <div class="row">
        <input type="text" id="lora-in" class="in" maxlength="140" placeholder="Mensagem de longa distância via LoRa..." />
        <button type="button" class="btn b-g" id="btn-lora-send">Enviar LoRa</button>
      </div>
      <div id="lora-log" class="log-box">Placa pronta. Conecte via Bluetooth ou USB para transmitir.</div>
    </div>
    <div id="lora-locked" class="locked-msg">
      🔒 Recurso exclusivo VIP. Ative sua chave VIP acima para conectar placas LoRa.
    </div>
  `;
  vipPad.appendChild(card);

  const el = (id) => document.getElementById(id);

  function syncLoraGate() {
    const ok = typeof isVip === "function" && isVip() && !(state.kids?.on && state.kids?.gps);
    el("lora-controls").style.display = ok ? "flex" : "none";
    el("lora-locked").style.display = ok ? "none" : "block";
    if (!ok && (bleDev || serialPort)) disconnectLora();
  }

  function setStatus(txt, connected) {
    el("lora-st").textContent = txt;
    el("btn-lora-off").style.display = connected ? "inline-flex" : "none";
  }

  function handleIncomingChunk(chunk) {
    rxBuf += chunk;
    const lines = rxBuf.split(/\r?\n/);
    rxBuf = lines.pop() || "";
    lines.forEach((raw) => {
      const msg = raw.trim();
      if (!msg) return;
      el("lora-log").innerHTML = `📩 <b>Recebido via LoRa:</b> ${esc(msg)}`;
      pushMsg(state.room.id, {
        autor: "📻 Rádio LoRa",
        nick: "lora_vip",
        texto: `📻 [LoRa] ${msg}`
      });
      beep(960, 1400);
      toast("Mensagem LoRa recebida!");
    });
  }

  async function disconnectLora() {
    try { if (bleDev?.gatt?.connected) bleDev.gatt.disconnect(); } catch (_) {}
    try { await serialReader?.cancel(); } catch (_) {}
    try { serialWriter?.releaseLock(); } catch (_) {}
    try { await serialPort?.close(); } catch (_) {}
    bleDev = bleTx = serialPort = serialWriter = serialReader = null;
    rxBuf = "";
    setStatus("Desconectada", false);
  }

  /* 1. Conexão Bluetooth BLE (Celular PWA no Chrome ou Desktop) */
  el("btn-lora-ble").onclick = async () => {
    if (!isVip()) return toast("Ative o VIP primeiro.");
    if (!navigator.bluetooth) return toast("Abra o ZapNick no Chrome (Web/PWA) para usar Bluetooth BLE.");
    try {
      await disconnectLora();
      bleDev = await navigator.bluetooth.requestDevice({
        filters: [{ services: [NUS_SVC] }],
        optionalServices: [NUS_SVC]
      });
      bleDev.addEventListener("gattserverdisconnected", () => setStatus("Desconectada", false));
      const server = await bleDev.gatt.connect();
      const svc = await server.getPrimaryService(NUS_SVC);
      bleTx = await svc.getCharacteristic(NUS_TX);
      const rx = await svc.getCharacteristic(NUS_RX);
      await rx.startNotifications();
      rx.addEventListener("characteristicvaluechanged", (e) => {
        handleIncomingChunk(new TextDecoder().decode(e.target.value));
      });
      setStatus("BLE Conectado", true);
      el("lora-log").textContent = `✅ Conectado via Bluetooth à placa: ${bleDev.name || "ESP32 LoRa"}`;
      toast("Placa LoRa conectada!");
    } catch (_) {
      toast("Conexão Bluetooth cancelada.");
    }
  };

  /* 2. Conexão Cabo USB (Web Serial — PC/Notebook) */
  el("btn-lora-usb").onclick = async () => {
    if (!isVip()) return toast("Ative o VIP primeiro.");
    if (!("serial" in navigator)) return toast("USB Serial disponível no Chrome/Edge de computador.");
    try {
      await disconnectLora();
      serialPort = await navigator.serial.requestPort();
      await serialPort.open({ baudRate: 115200 });
      const enc = new TextEncoderStream();
      enc.readable.pipeTo(serialPort.writable);
      serialWriter = enc.writable.getWriter();

      const dec = new TextDecoderStream();
      serialPort.readable.pipeTo(dec.writable);
      serialReader = dec.readable.getReader();

      setStatus("USB Conectado", true);
      el("lora-log").textContent = "✅ Placa LoRa conectada via cabo USB (115200 baud).";
      toast("Placa LoRa USB conectada!");

      (async () => {
        try {
          while (serialReader) {
            const { value, done } = await serialReader.read();
            if (done) break;
            if (value) handleIncomingChunk(value);
          }
        } catch (_) {}
      })();
    } catch (_) {
      toast("Conexão USB cancelada.");
    }
  };

  el("btn-lora-off").onclick = () => { disconnectLora(); toast("Placa desconectada."); };

  /* 3. Enviar Mensagem para a Placa LoRa */
  el("btn-lora-send").onclick = async () => {
    if (!isVip()) return toast("VIP expirado.");
    const txt = el("lora-in").value.trim();
    if (!txt) return toast("Digite uma mensagem para o rádio LoRa.");
    const payload = `@${state.user.nick}: ${txt}\n`;

    try {
      if (bleTx) {
        const bytes = new TextEncoder().encode(payload);
        for (let i = 0; i < bytes.length; i += 20) {
          await bleTx.writeValue(bytes.slice(i, i + 20));
        }
      } else if (serialWriter) {
        await serialWriter.write(payload);
      } else {
        return toast("Conecte uma placa LoRa (BLE ou USB) primeiro.");
      }

      el("lora-in").value = "";
      el("lora-log").textContent = `📡 Enviado pelo rádio LoRa: ${txt}`;
      pushMsg(state.room.id, { texto: `📡 [Enviado via LoRa] ${txt}` });
    } catch (_) {
      toast("Erro ao enviar para a placa. Reconecte e tente novamente.");
    }
  };

  /* 4. Ativação de Chave VIP Comprada (Firebase vip_keys) */
  el("btn-vip-key").onclick = async () => {
    const code = el("vip-key-in").value.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
    if (code.length < 5) return toast("Digite uma chave VIP válida.");

    if (db) {
      try {
        const snap = await db.ref("vip_keys/" + code).once("value");
        const k = snap.val();
        if (!k || k.ativo === false || (k.usadoPor && k.usadoPor !== state.user.nick)) {
          return toast("Chave VIP inválida ou já utilizada.");
        }
        const dias = Number(k.dias || 30);
        await db.ref("vip_keys/" + code).update({ usadoPor: state.user.nick, ativadoEm: Date.now() });
        state.vipUntil = Date.now() + dias * 86400000;
        save(); renderVip(); syncLoraGate();
        el("vip-key-in").value = "";
        return toast(`VIP ativado por ${dias} dias! Placa LoRa liberada.`);
      } catch (_) {
        return toast("Erro ao validar chave VIP no Firebase.");
      }
    }
    toast("Conecte o Firebase na aba Perfil para validar chaves VIP compradas.");
  };

  setInterval(syncLoraGate, 2000);
  syncLoraGate();
})();
