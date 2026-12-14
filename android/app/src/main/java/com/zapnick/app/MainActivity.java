package com.zapnick.app;

import android.Manifest;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.hardware.camera2.CameraManager;
import android.hardware.usb.UsbConstants;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbDeviceConnection;
import android.hardware.usb.UsbEndpoint;
import android.hardware.usb.UsbInterface;
import android.hardware.usb.UsbManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;

public class MainActivity extends BridgeActivity {

    private static final String ACTION_USB_PERMISSION = "com.zapnick.app.USB_PERMISSION";

    private UsbManager usbManager;
    private UsbDevice usbDevice;
    private UsbDeviceConnection usbConn;
    private UsbInterface usbDataIface;
    private UsbInterface usbCtrlIface;
    private UsbEndpoint usbEpIn;
    private UsbEndpoint usbEpOut;
    private volatile boolean usbRunning = false;
    private Thread usbReadThread;

    private final BroadcastReceiver usbReceiver = new BroadcastReceiver() {
        @Override
        @SuppressWarnings("deprecation")
        public void onReceive(Context context, Intent intent) {
            String action = intent.getAction();
            if (ACTION_USB_PERMISSION.equals(action)) {
                UsbDevice dev = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                    ? intent.getParcelableExtra(UsbManager.EXTRA_DEVICE, UsbDevice.class)
                    : intent.getParcelableExtra(UsbManager.EXTRA_DEVICE);
                if (intent.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false) && dev != null) {
                    abrirDispositivoUsb(dev);
                } else {
                    notificarStatusUsb("error", "Permissão USB OTG negada pelo usuário.");
                }
            } else if (UsbManager.ACTION_USB_DEVICE_DETACHED.equals(action)) {
                UsbDevice dev = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                    ? intent.getParcelableExtra(UsbManager.EXTRA_DEVICE, UsbDevice.class)
                    : intent.getParcelableExtra(UsbManager.EXTRA_DEVICE);
                if (dev != null && usbDevice != null && dev.getDeviceId() == usbDevice.getDeviceId()) {
                    fecharUsb(true);
                }
            }
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
        usbManager = (UsbManager) getSystemService(Context.USB_SERVICE);

        IntentFilter filter = new IntentFilter();
        filter.addAction(ACTION_USB_PERMISSION);
        filter.addAction(UsbManager.ACTION_USB_DEVICE_DETACHED);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(usbReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(usbReceiver, filter);
        }

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView wv = this.bridge.getWebView();
            WebSettings s = wv.getSettings();
            s.setGeolocationEnabled(true);
            s.setMediaPlaybackRequiresUserGesture(false);
            s.setUseWideViewPort(true);
            s.setLoadWithOverviewMode(true);
            s.setTextZoom(100);
            wv.addJavascriptInterface(new ZapNickBridge(), "ZapNickNative");
        }
        pedirPermissoes();
    }

    @Override
    @SuppressWarnings("deprecation")
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent != null && UsbManager.ACTION_USB_DEVICE_ATTACHED.equals(intent.getAction())) {
            UsbDevice dev = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                ? intent.getParcelableExtra(UsbManager.EXTRA_DEVICE, UsbDevice.class)
                : intent.getParcelableExtra(UsbManager.EXTRA_DEVICE);
            if (dev != null && usbManager != null && usbManager.hasPermission(dev)) {
                abrirDispositivoUsb(dev);
            }
        }
    }

    @Override
    public void onDestroy() {
        fecharUsb(false);
        try {
            unregisterReceiver(usbReceiver);
        } catch (Exception ignored) {}
        super.onDestroy();
    }

    public void pedirPermissoes() {
        String[] perms = {
            Manifest.permission.CAMERA,
            Manifest.permission.RECORD_AUDIO,
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION
        };
        List<String> req = new ArrayList<>();
        for (String p : perms) {
            if (ContextCompat.checkSelfPermission(this, p) != PackageManager.PERMISSION_GRANTED) {
                req.add(p);
            }
        }
        if (!req.isEmpty()) {
            ActivityCompat.requestPermissions(this, req.toArray(new String[0]), 101);
        }
    }

    private void chamarJs(String js) {
        runOnUiThread(() -> {
            if (this.bridge != null && this.bridge.getWebView() != null) {
                this.bridge.getWebView().evaluateJavascript(js, null);
            }
        });
    }

    private void notificarStatusUsb(String status, String msg) {
        String js = "window.onZapNickUsbStatus&&window.onZapNickUsbStatus("
            + JSONObject.quote(status) + "," + JSONObject.quote(msg) + ");";
        chamarJs(js);
    }

    private void notificarDadosUsb(String chunk) {
        String js = "window.onZapNickUsbData&&window.onZapNickUsbData("
            + JSONObject.quote(chunk) + ");";
        chamarJs(js);
    }

    private void iniciarConexaoUsb() {
        if (usbManager == null) {
            notificarStatusUsb("error", "Este aparelho não suporta USB Host OTG.");
            return;
        }
        HashMap<String, UsbDevice> devices = usbManager.getDeviceList();
        if (devices == null || devices.isEmpty()) {
            notificarStatusUsb("error", "Nenhuma placa encontrada na porta USB-C. Use cabo OTG de dados.");
            return;
        }

        UsbDevice alvo = null;
        for (UsbDevice d : devices.values()) {
            int vid = d.getVendorId();
            if (vid == 0x10C4 || vid == 0x1A86 || vid == 0x0403 || vid == 0x303A || vid == 0x067B) {
                alvo = d;
                break;
            }
            if (alvo == null) alvo = d;
        }

        if (usbManager.hasPermission(alvo)) {
            abrirDispositivoUsb(alvo);
        } else {
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                flags |= PendingIntent.FLAG_MUTABLE;
            }
            Intent permIntent = new Intent(ACTION_USB_PERMISSION);
            permIntent.setPackage(getPackageName());
            PendingIntent pi = PendingIntent.getBroadcast(this, 0, permIntent, flags);
            usbManager.requestPermission(alvo, pi);
            notificarStatusUsb("pending", "Autorize o acesso USB OTG na tela do Android...");
        }
    }

    private synchronized void abrirDispositivoUsb(UsbDevice dev) {
        fecharUsb(false);
        try {
            UsbDeviceConnection conn = usbManager.openDevice(dev);
            if (conn == null) {
                notificarStatusUsb("error", "Não foi possível abrir a porta USB da placa.");
                return;
            }

            UsbInterface ctrlIf = null;
            UsbInterface dataIf = null;
            UsbEndpoint epIn = null;
            UsbEndpoint epOut = null;

            for (int i = 0; i < dev.getInterfaceCount(); i++) {
                UsbInterface iface = dev.getInterface(i);
                if (iface.getInterfaceClass() == UsbConstants.USB_CLASS_COMM && ctrlIf == null) {
                    ctrlIf = iface;
                }
                UsbEndpoint foundIn = null;
                UsbEndpoint foundOut = null;
                for (int e = 0; e < iface.getEndpointCount(); e++) {
                    UsbEndpoint ep = iface.getEndpoint(e);
                    if (ep.getType() == UsbConstants.USB_ENDPOINT_XFER_BULK) {
                        if (ep.getDirection() == UsbConstants.USB_DIR_IN) foundIn = ep;
                        else if (ep.getDirection() == UsbConstants.USB_DIR_OUT) foundOut = ep;
                    }
                }
                if (foundIn != null && foundOut != null) {
                    dataIf = iface;
                    epIn = foundIn;
                    epOut = foundOut;
                    break;
                }
            }

            if (dataIf == null || epIn == null || epOut == null) {
                conn.close();
                notificarStatusUsb("error", "Dispositivo USB sem canal serial compatível.");
                return;
            }

            if (ctrlIf != null && ctrlIf != dataIf) {
                conn.claimInterface(ctrlIf, true);
            }
            if (!conn.claimInterface(dataIf, true)) {
                conn.close();
                notificarStatusUsb("error", "Falha ao assumir interface USB.");
                return;
            }

            int ctrlId = ctrlIf != null ? ctrlIf.getId() : dataIf.getId();
            configurarSerial115200(conn, dev, ctrlId);

            usbDevice = dev;
            usbConn = conn;
            usbCtrlIface = ctrlIf;
            usbDataIface = dataIf;
            usbEpIn = epIn;
            usbEpOut = epOut;
            usbRunning = true;

            final int vid = dev.getVendorId();
            usbReadThread = new Thread(() -> {
                byte[] buf = new byte[256];
                while (usbRunning) {
                    UsbDeviceConnection c = usbConn;
                    UsbEndpoint in = usbEpIn;
                    if (c == null || in == null) break;
                    int n = c.bulkTransfer(in, buf, buf.length, 300);
                    if (n > 0) {
                        int offset = (vid == 0x0403 && n >= 2) ? 2 : 0;
                        if (n > offset) {
                            notificarDadosUsb(new String(buf, offset, n - offset, StandardCharsets.UTF_8));
                        }
                    }
                }
            }, "ZapNick-USB-RX");
            usbReadThread.setDaemon(true);
            usbReadThread.start();

            String nome = dev.getProductName() != null ? dev.getProductName() : "ESP32 LoRa USB";
            notificarStatusUsb("connected", "Conectado via cabo USB-C OTG: " + nome);
        } catch (Exception e) {
            fecharUsb(false);
            notificarStatusUsb("error", "Erro USB OTG: " + e.getMessage());
        }
    }

    private void configurarSerial115200(UsbDeviceConnection conn, UsbDevice dev, int ifaceId) {
        int vid = dev.getVendorId();
        int pid = dev.getProductId();

        if (vid == 0x10C4) {
            byte[] baud = new byte[]{0x00, (byte) 0xC2, 0x01, 0x00};
            conn.controlTransfer(0x41, 0x00, 0x0001, ifaceId, null, 0, 500);
            conn.controlTransfer(0x41, 0x1E, 0x0000, ifaceId, baud, 4, 500);
            conn.controlTransfer(0x41, 0x03, 0x0800, ifaceId, null, 0, 500);
            conn.controlTransfer(0x41, 0x07, 0x0300, ifaceId, null, 0, 500);
        } else if (vid == 0x1A86 && (pid == 0x7523 || pid == 0x5523)) {
            conn.controlTransfer(0x40, 0xA1, 0x0000, 0x0000, null, 0, 500);
            conn.controlTransfer(0x40, 0x9A, 0x2518, 0x00C3, null, 0, 500);
            conn.controlTransfer(0x40, 0x9A, 0x1312, 0xCC03, null, 0, 500);
            conn.controlTransfer(0x40, 0x9A, 0x0F2C, 0x0008, null, 0, 500);
            conn.controlTransfer(0x40, 0xA4, 0x00FF, 0x0000, null, 0, 500);
        } else if (vid == 0x0403) {
            conn.controlTransfer(0x40, 0x00, 0x0000, 0, null, 0, 500);
            conn.controlTransfer(0x40, 0x03, 0x001A, 0, null, 0, 500);
            conn.controlTransfer(0x40, 0x04, 0x0008, 0, null, 0, 500);
        } else {
            byte[] lineCoding = new byte[]{0x00, (byte) 0xC2, 0x01, 0x00, 0x00, 0x00, 0x08};
            conn.controlTransfer(0x21, 0x20, 0x0000, ifaceId, lineCoding, 7, 500);
            conn.controlTransfer(0x21, 0x22, 0x0001, ifaceId, null, 0, 500);
        }
    }

    private synchronized void fecharUsb(boolean notificar) {
        usbRunning = false;
        if (usbReadThread != null) {
            usbReadThread.interrupt();
            usbReadThread = null;
        }
        if (usbConn != null) {
            try { if (usbDataIface != null) usbConn.releaseInterface(usbDataIface); } catch (Exception ignored) {}
            try { if (usbCtrlIface != null && usbCtrlIface != usbDataIface) usbConn.releaseInterface(usbCtrlIface); } catch (Exception ignored) {}
            try { usbConn.close(); } catch (Exception ignored) {}
        }
        usbConn = null;
        usbDevice = null;
        usbDataIface = null;
        usbCtrlIface = null;
        usbEpIn = null;
        usbEpOut = null;
        if (notificar) {
            notificarStatusUsb("disconnected", "Placa USB OTG desconectada.");
        }
    }

    public class ZapNickBridge {

        @JavascriptInterface
        public void conectarUsbOtg() {
            runOnUiThread(MainActivity.this::iniciarConexaoUsb);
        }

        @JavascriptInterface
        public void desconectarUsbOtg() {
            fecharUsb(true);
        }

        @JavascriptInterface
        public void enviarUsbOtg(String texto) {
            if (texto == null || !usbRunning || usbConn == null || usbEpOut == null) return;
            final byte[] data = texto.getBytes(StandardCharsets.UTF_8);
            new Thread(() -> {
                try {
                    UsbDeviceConnection c = usbConn;
                    UsbEndpoint out = usbEpOut;
                    if (c != null && out != null) {
                        c.bulkTransfer(out, data, data.length, 1000);
                    }
                } catch (Exception ignored) {}
            }, "ZapNick-USB-TX").start();
        }

        @JavascriptInterface
        public void lanterna(boolean ligar) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    CameraManager cm = (CameraManager) getSystemService(Context.CAMERA_SERVICE);
                    if (cm != null && cm.getCameraIdList().length > 0) {
                        cm.setTorchMode(cm.getCameraIdList()[0], ligar);
                    }
                }
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public void vibrar(long ms) {
            try {
                long d = Math.max(10L, Math.min(ms, 400L));
                Vibrator v;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                    v = vm != null ? vm.getDefaultVibrator() : null;
                } else {
                    v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                }
                if (v != null && v.hasVibrator()) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        v.vibrate(VibrationEffect.createOneShot(d, VibrationEffect.DEFAULT_AMPLITUDE));
                    } else {
                        v.vibrate(d);
                    }
                }
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void compartilhar(String titulo, String texto) {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType("text/plain");
                    i.putExtra(Intent.EXTRA_SUBJECT, titulo != null ? titulo : "ZapNick");
                    i.putExtra(Intent.EXTRA_TEXT, texto != null ? texto : "");
                    startActivity(Intent.createChooser(i, "Compartilhar"));
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void abrirUrl(String url) {
            if (url == null) return;
            String clean = url.trim();
            if (!clean.startsWith("http://") && !clean.startsWith("https://")) return;
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(clean)));
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void pedirPermissoes() {
            runOnUiThread(MainActivity.this::pedirPermissoes);
        }
    }
}
