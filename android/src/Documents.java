package com.daott.everpine;

import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.util.Base64;
import android.webkit.*;
import java.util.*;
import java.io.*;
import org.json.JSONObject;

/** Use transient system picker grants. Never expose a filesystem bridge to JavaScript. */
final class Documents implements DownloadListener {
    static final int READ = 41, WRITE = 42, MAX = 8*1024*1024;
    private final MainActivity host;
    private ValueCallback<Uri[]> picker;
    private WebMessagePort port;
    private byte[] bytes;

    Documents(MainActivity host) { this.host = host; }

    boolean open(ValueCallback<Uri[]> cb, WebChromeClient.FileChooserParams params) {
        if (picker != null || !MainActivity.trusted(host.web.getUrl())) return false;
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        List<String> accepted = new ArrayList<>();
        for (String type: params.getAcceptTypes()) {
            if (type.startsWith("image/") || type.startsWith("audio/")) accepted.add(type);
        }
        if (!accepted.isEmpty()) intent.putExtra(Intent.EXTRA_MIME_TYPES, accepted.toArray(new String[0]));
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);
        picker = cb;
        try { host.startActivityForResult(intent, READ); }
        catch (ActivityNotFoundException ex) { picker = null; cb.onReceiveValue(null); host.say("未找到文件选择器"); }
        return true;
    }

    private boolean readable(Uri u) {
        return u != null && "content".equals(u.getScheme()) && host.checkCallingOrSelfUriPermission(u,
            Intent.FLAG_GRANT_READ_URI_PERMISSION) == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }

    void result(int code,int result,Intent intent) {
        boolean ok = result == Activity.RESULT_OK && intent != null;
        if (code == READ && picker != null) {
            List<Uri> files = new ArrayList<>();
            if (ok && host.web != null && MainActivity.trusted(host.web.getUrl())) {
                ClipData clip = intent.getClipData();
                if (clip != null) {
                    for (int j=0; j<clip.getItemCount() && j<12; ++j) {
                        Uri u = clip.getItemAt(j).getUri();
                        if (readable(u)) files.add(u);
                    }
                } else if (readable(intent.getData())) files.add(intent.getData());
            }
            picker.onReceiveValue(files.isEmpty() ? null : files.toArray(new Uri[0]));
            picker = null;
        }
        if (code != WRITE || bytes == null) return;
        byte[] content = bytes;
        bytes = null;
        if (!ok || intent.getData() == null || !"content".equals(intent.getData().getScheme())) {
            Arrays.fill(content, (byte)0);
            return;
        }
        Uri dest = intent.getData();
        new Thread(() -> {
            try {
                try (OutputStream out = host.getContentResolver().openOutputStream(dest, "wt")) {
                    if (out == null) throw new IOException();
                    out.write(content);
                }
                host.runOnUiThread(() -> host.say("文件已保存"));
            } catch (IOException | RuntimeException e) {
                host.runOnUiThread(() -> host.say("未能保存文件，请换一个位置重试"));
            } finally { Arrays.fill(content, (byte)0); }
        }).start();
    }

    @Override public void onDownloadStart(String url, String ua, String disposition, String mime, long length) {
        if (port != null || bytes != null || !MainActivity.trusted(host.web.getUrl())) return;
        if (length > MAX || url == null || !(url.startsWith("blob:" + MainActivity.SITE + "/") || url.startsWith("data:"))) {
            host.say("请在浏览器中下载该文件");
            return;
        }
        String proposed = URLUtil.guessFileName(url,disposition,mime);
        String safe = proposed.replaceAll("[^a-zA-Z0-9._\\-\\u4e00-\\u9fff]", "_");
        if (safe.length() > 90) safe = safe.substring(safe.length()-90);
        String filename = safe.matches("(?i)[^.]([^/]*)\\.(everpine|txt|ics|json|png|jpg|jpeg|webp|zip|pdf|mp3|wav|ogg|m4a|webm|bin)") ? safe : "Everpine.bin";
        String type = mime != null && mime.matches("[A-Za-z0-9.+-]+/[A-Za-z0-9.+-]+") ? mime : "application/octet-stream";
        WebMessagePort[] pair = host.web.createWebMessageChannel();
        port = pair[0];
        port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort p, WebMessage message) {
                if (p != port) return;
                closePort();
                String raw = message.getData();
                if (!MainActivity.trusted(host.web.getUrl()) || raw == null || raw.isEmpty() || raw.length() > ((MAX+2)/3)*4) {
                    host.say("文件无法导出或超过 8 MB"); return;
                }
                try {
                    bytes = Base64.decode(raw,Base64.DEFAULT);
                    host.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE,filename), WRITE);
                } catch (ActivityNotFoundException | IllegalArgumentException e) {
                    bytes = null;
                    host.say("未能打开保存窗口");
                }
            }
        });
        String token = UUID.randomUUID().toString();
        // One message channel per requested download, bound to the production origin.
        String js = "(()=>{const listen=async e=>{if(e.data!=='"+token+"'||!e.ports[0])return;"
            + "removeEventListener('message',listen);const send=t=>e.ports[0].postMessage(t);"
            + "try{const blob=await (await fetch("+JSONObject.quote(url)+")).blob();"
            + "if(blob.size>"+MAX+")return send('');const r=new FileReader();"
            + "r.onload=()=>send(r.result.split(',')[1]);r.onerror=()=>send('');r.readAsDataURL(blob)"
            + "}catch{send('')}};addEventListener('message',listen);"
            + "setTimeout(()=>removeEventListener('message',listen),15000)})()";
        host.web.evaluateJavascript(js, ignored -> {
            if (port == pair[0]) host.web.postWebMessage(new WebMessage(token, new WebMessagePort[]{pair[1]}), Uri.parse(MainActivity.SITE));
        });
        host.web.postDelayed(() -> {
            if (port == pair[0]) { closePort(); host.say("文件导出超时，请重试"); }
        },15000);
    }

    void closePort() {
        if (port != null) { port.close(); port = null; }
    }

    void destroy() {
        if (picker != null) { picker.onReceiveValue(null); picker = null; }
        if (bytes != null) { Arrays.fill(bytes, (byte)0); bytes = null; }
        closePort();
    }
}
