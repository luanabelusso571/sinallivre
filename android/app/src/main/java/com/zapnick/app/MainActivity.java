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
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final String ACTION_USB_PERMISSION = "com.zapnick.app.USB_PERMISSION";
    private static final int REQ_PERMS = 4012;

    private UsbManager usbManager;
    private UsbDeviceConnection usbConnection;
    private UsbInterface usbInterface;
    private UsbEndpoint epIn;
    private UsbEndpoint epOut;
    private volatile boolean usbReading = false;

    private final BroadcastReceiver usbReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            String action = intent.getAction();
            if (ACTION_USB_PERMISSION.equals(action)) {
                UsbDevice device = intent.getParcelableExtra(UsbManager.EXTRA_DEVICE);
                if (intent.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false) && device != null) {
                    openUsbDevice(device);
                } else {
                    notifyJsUsbStatus("disconnected", "Permissão USB-C OTG negada.");
                }
            } else if (UsbManager.ACTION_USB_DEVICE_DETACHED.equals(action)) {
                closeUsb();
                notifyJsUsbStatus("disconnected", "Cabo USB-C OTG desconectado.");
            }
        }
    };

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        usbManager = (UsbManager) getSystemService(Context.USB_SERVICE);

        IntentFilter filter = new IntentFilter();
        filter.addAction(ACTION_USB_PERMISSION);
        filter.addAction(UsbManager.ACTION_USB_DEVICE_DETACHED);
        ContextCompat.registerReceiver(this, usbReceiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED);

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            WebSettings settings = webView.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setMediaPlaybackRequiresUserGesture(false);
            webView.addJavascriptInterface(new ZapNickBridge(), "ZapNickNative");
        }
    }

    private void runJs(final String script) {
        runOnUiThread(() -> {
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().evaluateJavascript(script, null);
            }
        });
    }

    private void notifyJsUsbStatus(String status, String msg) {
        runJs("window.onZapNickUsbStatus && window.onZapNickUsbStatus("
                + JSONObject.quote(status) + "," + JSONObject.quote(msg) + ");");
    }

    private void notifyJsUsbData(String text) {
        runJs("window.onZapNickUsbData && window.onZapNickUsbData(" + JSONObject.quote(text) + ");");
    }

    private void findAndConnectUsb() {
        if (usbManager == null) {
            notifyJsUsbStatus("disconnected", "USB OTG indisponível neste aparelho.");
            return;
        }
        HashMap<String, UsbDevice> devices = usbManager.getDeviceList();
        if (devices == null || devices.isEmpty()) {
            notifyJsUsbStatus("disconnected", "Nenhuma placa LoRa detectada no USB-C.");
            return;
        }
        UsbDevice target = devices.values().iterator().next();
        if (usbManager.hasPermission(target)) {
            openUsbDevice(target);
        } else {
            notifyJsUsbStatus("pending", "Autorize o acesso USB-C na tela...");
            int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0;
            PendingIntent pi = PendingIntent.getBroadcast(this, 0, new Intent(ACTION_USB_PERMISSION), flags);
            usbManager.requestPermission(target, pi);
        }
    }

    private void openUsbDevice(UsbDevice device) {
        closeUsb();
        try {
            UsbInterface chosenIface = null;
            UsbEndpoint in = null;
            UsbEndpoint out = null;

            for (int i = 0; i < device.getInterfaceCount(); i++) {
                UsbInterface iface = device.getInterface(i);
                UsbEndpoint tmpIn = null;
                UsbEndpoint tmpOut = null;
                for (int j = 0; j < iface.getEndpointCount(); j++) {
                    UsbEndpoint ep = iface.getEndpoint(j);
                    if (ep.getType() == UsbConstants.USB_ENDPOINT_XFER_BULK) {
                        if (ep.getDirection() == UsbConstants.USB_DIR_IN) tmpIn = ep;
                        else if (ep.getDirection() == UsbConstants.USB_DIR_OUT) tmpOut = ep;
                    }
                }
                if (tmpIn != null && tmpOut != null) {
                    chosenIface = iface;
                    in = tmpIn;
                    out = tmpOut;
                    break;
                }
            }

            if (chosenIface == null) {
                notifyJsUsbStatus("disconnected", "Interface serial USB não encontrada.");
                return;
            }

            UsbDeviceConnection conn = usbManager.openDevice(device);
            if (conn == null || !conn.claimInterface(chosenIface, true)) {
                notifyJsUsbStatus("disconnected", "Falha ao abrir porta USB-C.");
                return;
            }

            usbConnection = conn;
            usbInterface = chosenIface;
            epIn = in;
            epOut = out;
            usbReading = true;

            String prod = device.getProductName() != null ? device.getProductName() : "LoRa USB";
            notifyJsUsbStatus("connected", "Conectado via USB-C OTG (" + prod + ")");

            Thread reader = new Thread(() -> {
                byte[] buffer = new byte[512];
                while (usbReading && usbConnection != null && epIn != null) {
                    int len = usbConnection.bulkTransfer(epIn, buffer, buffer.length, 400);
                    if (len > 0) {
                        String chunk = new String(buffer, 0, len, StandardCharsets.UTF_8);
                        notifyJsUsbData(chunk);
                    }
                }
            });
            reader.setDaemon(true);
            reader.start();
        } catch (Exception e) {
            closeUsb();
            notifyJsUsbStatus("disconnected", "Erro USB: " + e.getMessage());
        }
    }

    private void closeUsb() {
        usbReading = false;
        try {
            if (usbConnection != null) {
                if (usbInterface != null) usbConnection.releaseInterface(usbInterface);
                usbConnection.close();
            }
        } catch (Exception ignored) {}
        usbConnection = null;
        usbInterface = null;
        epIn = null;
        epOut = null;
    }

    @Override
    public void onDestroy() {
        closeUsb();
        try {
            unregisterReceiver(usbReceiver);
        } catch (Exception ignored) {}
        super.onDestroy();
    }

    public class ZapNickBridge {
        @JavascriptInterface
        public void pedirPermissoes() {
            String[] perms = new String[]{
                Manifest.permission.CAMERA,
                Manifest.permission.RECORD_AUDIO,
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            };
            List<String> missing = new ArrayList<>();
            for (String p : perms) {
                if (ContextCompat.checkSelfPermission(MainActivity.this, p) != PackageManager.PERMISSION_GRANTED) {
                    missing.add(p);
                }
            }
            if (!missing.isEmpty()) {
                ActivityCompat.requestPermissions(MainActivity.this, missing.toArray(new String[0]), REQ_PERMS);
            }
        }

        @JavascriptInterface
        public void vibrar(int ms) {
            try {
                Vibrator v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                if (v == null) return;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(VibrationEffect.createOneShot(Math.max(10, ms), VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    v.vibrate(Math.max(10, ms));
                }
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void lanterna(boolean ligar) {
            try {
                CameraManager cm = (CameraManager) getSystemService(Context.CAMERA_SERVICE);
                if (cm != null && cm.getCameraIdList().length > 0) {
                    cm.setTorchMode(cm.getCameraIdList()[0], ligar);
                }
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void compartilhar(String titulo, String texto) {
            try {
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_SUBJECT, titulo);
                send.putExtra(Intent.EXTRA_TEXT, texto);
                startActivity(Intent.createChooser(send, titulo));
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void abrirUrl(String url) {
            try {
                Intent view = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                startActivity(view);
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void conectarUsbOtg() {
            findAndConnectUsb();
        }

        @JavascriptInterface
        public void desconectarUsbOtg() {
            closeUsb();
            notifyJsUsbStatus("disconnected", "Rádio USB-C desconectado.");
        }

        @JavascriptInterface
        public void enviarUsbOtg(String dados) {
            if (usbConnection == null || epOut == null || dados == null) {
                notifyJsUsbStatus("disconnected", "Conecte a placa USB-C primeiro.");
                return;
            }
            byte[] bytes = dados.getBytes(StandardCharsets.UTF_8);
            new Thread(() -> {
                try {
                    usbConnection.bulkTransfer(epOut, bytes, bytes.length, 1000);
                } catch (Exception e) {
                    notifyJsUsbStatus("disconnected", "Falha ao enviar via USB-C.");
                }
            }).start();
        }
    }
}
