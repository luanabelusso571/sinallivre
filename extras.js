// Lives dentro do app, conversa pela rede local e ponte LoRa por Bluetooth.

// === LIVES ===
function liveEmbedUrl(value, host = 'zapnick.com.br') {
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== 'https:') return null;
  const name = url.hostname.replace(/^(www|m)\./, '');
  const parts = url.pathname.split('/').filter(Boolean);
  const channel = parts.length === 1 && /^\w{3,30}$/.test(parts[0]) ? parts[0] : '';
  if (name === 'youtube.com' || name === 'youtu.be') {
    const id = name === 'youtu.be' ? parts[0]
      : parts[0] === 'watch' ? url.searchParams.get('v')
      : ['live', 'shorts', 'embed'].includes(parts[0]) ? parts[1] : '';
    return /^[\w-]{11}$/.test(id || '') ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }
  if (name === 'twitch.tv') return channel ? `https://player.twitch.tv/?channel=${channel}&parent=${encodeURIComponent(host)}` : null;
  if (name === 'kick.com') return channel ? `https://player.kick.com/${channel}` : null;
  if (name === 'facebook.com' && (parts.includes('videos') || parts[0] === 'watch')) {
    return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url.href)}`;
  }
  if (name === 'vdo.ninja') {
    const id = url.searchParams.get('view'), password = url.searchParams.get('password');
    return /^\w{8,40}$/.test(id || '') && /^\w{8,40}$/.test(password || '')
      ? `https://vdo.ninja/?view=${id}&password=${password}` : null;
  }
  return null;
}

function makeLiveFrame(src, title) {
  const frame = document.createElement('iframe');
  frame.title = title;
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-presentation');
  frame.setAttribute('allow', 'camera; microphone; autoplay; fullscreen; encrypted-media; picture-in-picture');
  frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
  frame.setAttribute('style', 'width:100%;aspect-ratio:16/9;min-height:240px;border:0;border-radius:12px');
  frame.src = src;
  return frame;
}

let hostedLive = null, liveStarting = false;

async function startAppLive() {
  if (hostedLive || liveStarting) return toast('Encerre a live atual antes de começar outra.');
  if (DB.mode === 'kids') return toast('Lives estão desativadas no Modo Kids.');
  if (!requireVip('Fazer live no app')) return;
  if (!hasCloud() || !ZapNickCloud.getSession()) { toast('Entre na conta para fazer uma live.'); return openAccountModal(); }
  const title = $('hostLiveTitle').value.trim();
  if (title.length < 3) return toast('Dê um título com pelo menos 3 letras.');
  const random = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');
  const id = random(), password = random();
  const url = `https://vdo.ninja/?view=${id}&password=${password}`;
  liveStarting = true;
  try {
    await ZapNickCloud.addLiveWallEntry(title, url);
    hostedLive = { url };
    $('hostLiveFrame').replaceChildren(makeLiveFrame(`https://vdo.ninja/?push=${id}&password=${password}&webcam`, 'Sua live'));
    $('hostLiveStop').classList.remove('hide');
    toast('Live anunciada no mural. Toque em START no quadro para ligar a câmera.');
    await loadLiveWall();
  } catch (e) { toast(e.message || 'Não foi possível iniciar a live.'); }
  finally { liveStarting = false; }
}

async function stopAppLive() {
  if (!hostedLive) return;
  const { url } = hostedLive;
  hostedLive = null;
  $('hostLiveFrame').replaceChildren();
  $('hostLiveStop').classList.add('hide');
  try {
    const own = ZapNickCloud.getSession()?.userId;
    const entry = (await ZapNickCloud.getLiveWall()).find(item => item.url === url && item.author_id === own);
    if (entry) await ZapNickCloud.removeLiveWallEntry(entry.id);
    await loadLiveWall();
  } catch { toast('Live encerrada. Remova a divulgação manualmente no mural.'); }
}

// === CONVERSA PELA REDE LOCAL (Wi‑Fi / ponto de acesso) ===
let nearbyPeer = null, nearbyChannel = null, nearbyStream = null, nearbyGeneration = 0, nearbyBusy = false;

function stopNearby(status = 'Desconectado.') {
  ++nearbyGeneration;
  const peer = nearbyPeer, channel = nearbyChannel, stream = nearbyStream;
  nearbyPeer = null;
  nearbyChannel = null;
  nearbyStream = null;
  nearbyBusy = false;
  channel?.close();
  peer?.close();
  stream?.getTracks().forEach(track => track.stop());
  $('nearbyAudio').srcObject = null;
  $('nearbyLocal').value = '';
  $('nearbyStatus').textContent = status;
}
function closeNearby() {
  stopNearby();
  $('nearbyRemote').value = '';
  $('nearbyInput').value = '';
  $('nearbyMessages').replaceChildren();
  closeM('m-nearby');
}
function appendNearbyMessage(sender, text) {
  const box = $('nearbyMessages'), row = document.createElement('div');
  row.textContent = `${sender}: ${text}`;
  box.appendChild(row);
  while (box.children.length > 100) box.firstElementChild.remove();
  box.scrollTop = box.scrollHeight;
}
function attachNearbyChannel(channel, peer, generation) {
  if (nearbyChannel || channel.label !== 'zapnick-nearby-v1') {
    channel.close();
    return;
  }
  nearbyChannel = channel;
  const current = () => nearbyPeer === peer && nearbyGeneration === generation;
  channel.onopen = () => {
    if (current()) $('nearbyStatus').textContent = 'Conectado diretamente. Confirme a identidade pelo canal usado para trocar os convites.';
  };
  channel.onclose = () => {
    if (current()) $('nearbyStatus').textContent = 'A conversa foi encerrada. Toque em Encerrar para começar novamente.';
  };
  channel.onerror = () => { if (current()) toast('Erro na conversa local.'); };
  channel.onmessage = event => {
    if (!current()) return;
    try {
      if (typeof event.data !== 'string' || event.data.length > 10000) throw new Error('Mensagem local inválida.');
      const message = JSON.parse(event.data);
      if (message?.type !== 'message' || typeof message.text !== 'string' ||
          !message.text.trim() || new TextEncoder().encode(message.text).length > 4096) {
        throw new Error('Mensagem local inválida.');
      }
      appendNearbyMessage('Outra pessoa', message.text);
    } catch (error) { toast(error.message || 'Mensagem local inválida.'); }
  };
}
function makeNearbyPeer(generation) {
  if (!window.isSecureContext || !window.RTCPeerConnection) {
    throw new Error('A conexão local exige navegador atualizado em HTTPS.');
  }
  const peer = new RTCPeerConnection({ iceServers:[] });
  nearbyPeer = peer;
  peer.ondatachannel = event => attachNearbyChannel(event.channel, peer, generation);
  peer.ontrack = event => {
    if (nearbyPeer !== peer || nearbyGeneration !== generation || DB.mode === 'kids' || event.track.kind !== 'audio') {
      event.track.stop();
      return;
    }
    $('nearbyAudio').srcObject = event.streams[0] || new MediaStream([event.track]);
  };
  peer.onconnectionstatechange = () => {
    if (nearbyPeer !== peer || nearbyGeneration !== generation) return;
    if (peer.connectionState === 'failed') stopNearby('A conexão local falhou. Confira a rede e tente novamente.');
    else if (peer.connectionState === 'disconnected') $('nearbyStatus').textContent = 'Conexão interrompida. Verifique a rede.';
  };
  return peer;
}
async function addNearbyMicrophone(peer, generation) {
  if (!$('nearbyVoice').checked) return;
  if (DB.mode === 'kids') throw new Error('Chamadas de voz estão desativadas no Modo Kids.');
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microfone indisponível neste aparelho.');
  const stream = await navigator.mediaDevices.getUserMedia({ audio:true, video:false });
  if (nearbyPeer !== peer || nearbyGeneration !== generation) {
    stream.getTracks().forEach(track => track.stop());
    throw new Error('Conexão local cancelada.');
  }
  nearbyStream = stream;
  stream.getAudioTracks().forEach(track => peer.addTrack(track, stream));
}
function readNearbySignal(type) {
  const input = $('nearbyRemote').value.trim();
  if (!input || input.length > 50000) throw new Error('Cole um convite ou resposta válido.');
  let signal;
  try { signal = JSON.parse(input); }
  catch { throw new Error('Convite ou resposta inválido.'); }
  if (signal?.version !== 1 || signal.type !== type || typeof signal.sdp !== 'string' ||
      !signal.sdp || signal.sdp.length > 45000) throw new Error('Convite ou resposta inválido.');
  return { type:signal.type, sdp:signal.sdp };
}
async function writeNearbySignal(peer, generation) {
  if (peer.iceGatheringState !== 'complete') {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        peer.removeEventListener('icegatheringstatechange', changed);
        reject(new Error('Não foi possível preparar a conexão local. Confira a rede.'));
      }, 10000);
      function changed() {
        if (peer.iceGatheringState !== 'complete') return;
        clearTimeout(timeout);
        peer.removeEventListener('icegatheringstatechange', changed);
        resolve();
      }
      peer.addEventListener('icegatheringstatechange', changed);
      changed();
    });
  }
  if (nearbyPeer !== peer || nearbyGeneration !== generation) throw new Error('Conexão local cancelada.');
  const description = peer.localDescription;
  if (!description?.sdp || !/^a=candidate:/m.test(description.sdp)) {
    throw new Error('Nenhum endereço local encontrado. Confira a rede do aparelho.');
  }
  $('nearbyLocal').value = JSON.stringify({ version:1, type:description.type, sdp:description.sdp });
  $('nearbyStatus').textContent = description.type === 'offer'
    ? 'Envie seu convite pelo canal confiável e cole aqui a resposta recebida.'
    : 'Envie sua resposta pelo canal confiável a quem criou o convite.';
}
async function createNearbyOffer() {
  if (nearbyPeer || nearbyBusy) return toast('Encerre a conexão local atual antes de começar outra.');
  nearbyBusy = true;
  const generation = ++nearbyGeneration;
  try {
    const peer = makeNearbyPeer(generation);
    attachNearbyChannel(peer.createDataChannel('zapnick-nearby-v1'), peer, generation);
    peer.addTransceiver('audio', { direction:DB.mode === 'kids' ? 'inactive' : 'sendrecv' });
    await addNearbyMicrophone(peer, generation);
    await peer.setLocalDescription(await peer.createOffer());
    await writeNearbySignal(peer, generation);
  } catch (error) {
    if (nearbyGeneration === generation) {
      stopNearby();
      toast(error.message || 'Não foi possível criar o convite local.');
    }
  } finally { if (nearbyGeneration === generation) nearbyBusy = false; }
}
async function answerNearbyOffer() {
  if (nearbyPeer || nearbyBusy) return toast('Encerre a conexão local atual antes de começar outra.');
  nearbyBusy = true;
  const generation = ++nearbyGeneration;
  try {
    const offer = readNearbySignal('offer');
    const peer = makeNearbyPeer(generation);
    await peer.setRemoteDescription(offer);
    peer.getTransceivers().forEach(transceiver => {
      if (DB.mode === 'kids' || transceiver.receiver.track.kind !== 'audio') transceiver.direction = 'inactive';
    });
    if ($('nearbyVoice').checked && !peer.getTransceivers().some(transceiver => transceiver.receiver.track.kind === 'audio')) {
      throw new Error('O convite não permite chamada de voz.');
    }
    await addNearbyMicrophone(peer, generation);
    await peer.setLocalDescription(await peer.createAnswer());
    await writeNearbySignal(peer, generation);
  } catch (error) {
    if (nearbyGeneration === generation) {
      stopNearby();
      toast(error.message || 'Não foi possível responder ao convite local.');
    }
  } finally { if (nearbyGeneration === generation) nearbyBusy = false; }
}
async function finishNearbyAnswer() {
  if (!nearbyPeer || nearbyPeer.signalingState !== 'have-local-offer' || nearbyBusy) {
    return toast('Crie um convite antes de aceitar a resposta.');
  }
  const peer = nearbyPeer, generation = nearbyGeneration;
  nearbyBusy = true;
  try {
    await peer.setRemoteDescription(readNearbySignal('answer'));
    if (nearbyPeer === peer && nearbyGeneration === generation) $('nearbyStatus').textContent = 'Conectando pela rede local...';
  } catch (error) { toast(error.message || 'Não foi possível aceitar a resposta.'); }
  finally { if (nearbyGeneration === generation) nearbyBusy = false; }
}
function sendNearbyMessage() {
  const input = $('nearbyInput'), text = input.value.trim();
  if (!text) return;
  if (new TextEncoder().encode(text).length > 4096) return toast('Mensagem muito longa para a conexão local.');
  if (nearbyChannel?.readyState !== 'open') return toast('Conecte os aparelhos antes de enviar.');
  try {
    nearbyChannel.send(JSON.stringify({ type:'message', text }));
    appendNearbyMessage('Você', text);
    input.value = '';
  } catch { toast('Não foi possível enviar a mensagem local.'); }
}
async function copyNearbySignal() {
  const text = $('nearbyLocal').value;
  if (!text) return toast('Crie um convite ou resposta primeiro.');
  if (!window.isSecureContext || !navigator.clipboard) return toast('A cópia segura não está disponível. Selecione e copie o texto.');
  try { await navigator.clipboard.writeText(text); toast('Copiado. Compartilhe apenas por um canal confiável.'); }
  catch { toast('Não foi possível copiar. Selecione e copie o texto.'); }
}
async function shareNearbySignal() {
  const text = $('nearbyLocal').value;
  if (!text) return toast('Crie um convite ou resposta primeiro.');
  if (!navigator.share) return toast('Compartilhamento indisponível. Copie e envie por um canal confiável.');
  try { await navigator.share({ title:'Convite local ZapNick', text }); }
  catch { toast('Compartilhamento cancelado ou indisponível.'); }
}
async function playNearbyAudio() {
  try { await $('nearbyAudio').play(); }
  catch { toast('Não foi possível ativar o som. Verifique o volume do aparelho.'); }
}

// === LoRa (placa ESP32 via Bluetooth) ===
const LORA_SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const LORA_RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
const LORA_TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';
let loraDevice = null, loraWriter = null, loraKey = null, loraBuffer = '';

async function deriveLoraKey(code) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name:'PBKDF2', hash:'SHA-256', salt:new TextEncoder().encode('zapnick-lora-v1'), iterations:200000 },
    material, { name:'AES-GCM', length:256 }, false, ['encrypt', 'decrypt']);
}
async function sealLora(key, text) {
  const plain = new TextEncoder().encode(text);
  if (plain.length > 100) throw new Error('Mensagem longa demais para o rádio (máximo 100 bytes).');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name:'AES-GCM', iv }, key, plain));
  return 'ZN1:' + btoa(String.fromCharCode(...iv, ...sealed));
}
async function openLora(key, packet) {
  const bytes = Uint8Array.from(atob(packet.slice(4)), c => c.charCodeAt(0));
  const plain = await crypto.subtle.decrypt({ name:'AES-GCM', iv:bytes.slice(0, 12) }, key, bytes.slice(12));
  return new TextDecoder().decode(plain);
}
function appendLora(text) {
  const box = $('loraMessages'), row = document.createElement('div');
  row.textContent = text;
  box.appendChild(row);
  while (box.children.length > 100) box.firstElementChild.remove();
  box.scrollTop = box.scrollHeight;
}
async function receiveLora(chunk) {
  loraBuffer += chunk;
  const lines = loraBuffer.split('\n');
  loraBuffer = lines.pop().slice(-600);
  for (const line of lines.map(l => l.trim()).filter(Boolean)) {
    if (!line.startsWith('ZN1:')) { appendLora(`Aviso sem proteção: ${line}`); continue; }
    try { appendLora(`Recebida: ${await openLora(loraKey, line)}`); }
    catch { appendLora('Recebida uma mensagem que não abre com este código.'); }
  }
}
function disconnectLora() {
  const device = loraDevice;
  loraDevice = loraWriter = loraKey = null;
  loraBuffer = '';
  device?.gatt?.disconnect();
  $('loraStatus').textContent = 'Desconectado.';
}
async function connectLora() {
  if (DB.mode === 'kids') return toast('O rádio está desativado no Modo Kids.');
  if (!navigator.bluetooth) return toast('Bluetooth indisponível aqui. Abra o site no Chrome (Android ou computador).');
  const code = $('loraCode').value;
  if (code.length < 8) return toast('Combine um código secreto com pelo menos 8 caracteres.');
  disconnectLora();
  try {
    const device = await navigator.bluetooth.requestDevice({ filters:[{ services:[LORA_SERVICE] }] });
    loraDevice = device;
    device.addEventListener('gattserverdisconnected', () => { if (loraDevice === device) disconnectLora(); });
    const service = await (await device.gatt.connect()).getPrimaryService(LORA_SERVICE);
    const notifications = await service.getCharacteristic(LORA_TX);
    loraKey = await deriveLoraKey(code);
    await notifications.startNotifications();
    const decoder = new TextDecoder();
    notifications.addEventListener('characteristicvaluechanged', event => receiveLora(decoder.decode(event.target.value, { stream:true })));
    loraWriter = await service.getCharacteristic(LORA_RX);
    $('loraStatus').textContent = `Conectado à placa ${device.name || 'LoRa'}.`;
  } catch {
    disconnectLora();
    toast('Não foi possível conectar à placa LoRa.');
  }
}
async function sendLora() {
  const input = $('loraInput'), text = input.value.trim();
  if (!text) return;
  if (!loraWriter) return toast('Conecte a placa primeiro.');
  try {
    await loraWriter.writeValueWithResponse(new TextEncoder().encode(await sealLora(loraKey, text)));
    appendLora(`Enviada à placa: ${text}`);
    input.value = '';
  } catch (e) { toast(e.message || 'Não foi possível enviar pela placa.'); }
}
