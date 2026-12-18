package com.daott.everpine;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.util.Locale;

public final class MainActivity extends Activity {
    static final String SITE = "https://everpine.daott.com";
    static final String ALERTS = "/#notifications";
    static final int PAPER = 0xfff8f2de, GOLD = 0xffffd795, INK = 0xff0a2133, FROST = 0xffc7dae3;
    FrameLayout root, panel;
    WebView web;
    Documents files;
    ProgressBar progress;
    SharedPreferences prefs;
    boolean active, started, game;
    String failed, problem;
    String retryRoute = "/";
    int pending = -1;
    Button reminder;
    int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
    void say(String text) { Toast.makeText(this, text, Toast.LENGTH_LONG).show(); }
    boolean visible() { return panel.getVisibility() == View.GONE; }
    static boolean trusted(String url) {
        if (url == null) return false;
        Uri uri = Uri.parse(url);
        return "https".equals(uri.getScheme()) && "everpine.daott.com".equals(uri.getEncodedAuthority());
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("settings", 0);
        root = new FrameLayout(this);
        root.setBackgroundColor(INK);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets pad = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(pad.left, pad.top, pad.right, pad.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(root);
        panel = new FrameLayout(this);
        root.addView(panel);
        if (state != null) pending = state.getInt("pending",-1);
        if (Reminder.OPEN.equals(getIntent().getAction())) go(ALERTS);
        else menu();
    }

    // Keep the native launcher and reminder settings usable without a web renderer.
    boolean ensureRenderer(String path) {
        if (web != null) return true;
        try {
            if (WebView.getCurrentWebViewPackage() == null) throw new IllegalStateException();
            web = new WebView(this);
        } catch (RuntimeException | LinkageError unavailable) {
            problem = "网页组件暂时不可用，请在系统中启用或更新 Android System WebView 后重试。";
            offline(SITE + path);
            return false;
        }
        root.addView(web, 0);
        web.setBackgroundColor(INK);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSafeBrowsingEnabled(true);
        settings.setGeolocationEnabled(false);
        settings.setUserAgentString(settings.getUserAgentString() + " EverpineAndroid/3.0.0");
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        files = new Documents(this);
        web.setDownloadListener(files);
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setVisibility(View.GONE);
        root.addView(progress, 1, new FrameLayout.LayoutParams(-1, dp(3)));
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView w, int value) {
                progress.setVisibility(value >= 100 ? View.GONE : View.VISIBLE);
                progress.setProgress(value);
            }
            @Override public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> cb, FileChooserParams params) {
                return files.open(cb, params);
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean onRenderProcessGone(WebView w, RenderProcessGoneDetail detail) {
                if (w != web) return true;
                String retry = retryRoute;
                disposeRenderer();
                problem = "页面已中断，未保存的操作可能丢失。可以重新打开。";
                offline(SITE + retry);
                return true;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest req) {
                Uri uri = req.getUrl();
                if (trusted(uri.toString())) return false;
                if (req.isForMainFrame() && req.hasGesture() && "https".equals(uri.getScheme()) && uri.getHost() != null) {
                    new AlertDialog.Builder(MainActivity.this).setTitle("在浏览器中打开？")
                        .setMessage(uri.getHost()).setNegativeButton("取消", null)
                        .setPositiveButton("打开", (d, x) -> {
                            try { startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE)); }
                            catch (ActivityNotFoundException e) { say("未找到可用的浏览器"); }
                        }).show();
                }
                return true;
            }
            @Override public void onPageStarted(WebView w, String url, Bitmap icon) {
                files.closePort();
                if (!trusted(url)) { w.stopLoading(); return; }
                route(url);
            }
            @Override public void doUpdateVisitedHistory(WebView w, String url, boolean reload) {
                if (trusted(url)) route(url);
            }
            @Override public void onReceivedError(WebView w, WebResourceRequest req, WebResourceError error) {
                if (req.isForMainFrame()) offline(req.getUrl().toString());
            }
            @Override public void onReceivedHttpError(WebView w, WebResourceRequest req, WebResourceResponse error) {
                if (req.isForMainFrame() && error.getStatusCode() >= 400) offline(req.getUrl().toString());
            }
        });
        return true;
    }

    void disposeRenderer() {
        if (web == null) return;
        WebView old = web;
        web = null;
        root.removeView(old);
        root.removeView(progress);
        files.destroy();
        files = null;
        old.destroy();
        started = false;
    }

    void route(String url) {
        String path = Uri.parse(url).getPath();
        // Only keep public navigation paths. Never persist fragments, credentials or form data.
        retryRoute = path != null && path.matches("/(?:village|v/[A-Za-z0-9_-]+|collective|memories|capsules|security|privacy)?") ? path : "/";
        game = "/village".equals(path) || (path != null && path.startsWith("/v/"));
        display();
    }

    void display() {
        boolean full = game && visible();
        int rotation = full && prefs.getBoolean("wide", false)
            ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
        if (getRequestedOrientation() != rotation) setRequestedOrientation(rotation);
        if (full) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            if (full) c.hide(WindowInsets.Type.systemBars());
            else c.show(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(full ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY |
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN : 0);
        }
    }

    void go(String path) {
        problem = null;
        if (!ensureRenderer(path)) return;
        started = true;
        failed = null;
        resumePage();
        route(SITE + path);
        web.loadUrl(SITE + path);
    }

    void resumePage() {
        panel.setVisibility(View.GONE);
        web.setVisibility(View.VISIBLE);
        if (active) web.onResume();
        display();
    }

    void offline(String url) {
        failed = trusted(url) ? url : SITE + "/";
        menu();
    }

    TextView title(LinearLayout box, String text, int size, int color, int margin) {
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextColor(color);
        t.setTextSize(size);
        t.setPadding(dp(6),dp(margin),dp(6),dp(5));
        box.addView(t);
        return t;
    }

    Button control(LinearLayout box, String text, boolean primary, Runnable fn) {
        Button b = new Button(this);
        b.setText(text);
        b.setTextSize(primary ? 17 : 15);
        b.setTextColor(primary ? INK : PAPER);
        b.setAllCaps(false);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(primary ? GOLD : 0xec15334a);
        bg.setCornerRadius(dp(15));
        bg.setStroke(dp(1),primary ? GOLD : 0x455b90ac);
        b.setBackground(new android.graphics.drawable.RippleDrawable(
            android.content.res.ColorStateList.valueOf(0x33ffffff), bg, null));
        b.setOnClickListener(v -> {
            v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            fn.run();
        });
        boolean row = box.getOrientation() == LinearLayout.HORIZONTAL;
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(row ? 0 : -1, -2, row ? 1f : 0f);
        p.setMargins(dp(4),dp(5),dp(4),dp(5));
        b.setMinHeight(dp(52));
        box.addView(b, p);
        return b;
    }

    void pair(LinearLayout box, String a, String pathA, String b, String pathB) {
        LinearLayout row = new LinearLayout(this);
        box.addView(row, -1,-2);
        control(row, a, false, () -> go(pathA));
        control(row, b, false, () -> go(pathB));
    }

    void menu() {
        if (web != null) {
            web.onPause();
            web.setVisibility(View.INVISIBLE);
        }
        panel.setVisibility(View.VISIBLE);
        panel.removeAllViews();
        panel.setBackgroundColor(INK);
        display();
        ImageView art = new ImageView(this);
        art.setImageResource(R.drawable.chalet);
        art.setScaleType(ImageView.ScaleType.CENTER_CROP);
        panel.addView(art);
        ScrollView scroll = new ScrollView(this);
        scroll.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
            new int[] {0x60102637, 0xbc0b1c2b, 0xfa0b1c2b}));
        panel.addView(scroll);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(20),dp(30),dp(20),dp(30));
        scroll.addView(box, -1,-2);
        title(box, "E V E R P I N E     /     3.0", 12, GOLD, 15);
        title(box, "冬枝", 38, PAPER, 1).setTypeface(Typeface.SERIF, Typeface.BOLD);
        if (failed != null) {
            title(box, problem == null ? "暂时无法访问冬枝，请检查网络后重试。" : problem, 15, PAPER, 12);
            control(box, "重新连接", true, () -> go(failed.substring(SITE.length())));
            if (retryRoute.startsWith("/v/")) {
                control(box, "用轻量地图打开", false, () -> go(retryRoute + "?lite=1"));
            }
        } else if (started) {
            control(box, "继续刚才的页面", true, this::resumePage);
        }
        control(box, "我的冬枝", !started, () -> go("/"));
        boolean lite = prefs.getBoolean("lite", getSystemService(ActivityManager.class).isLowRamDevice());
        pair(box, "冬日小镇", lite ? "/village?lite=1" : "/village", "共生之树", "/collective");
        pair(box, "时间胶囊", "/capsules", "历年纪念馆", "/memories");
        pair(box, "通知中心", ALERTS, "隐私与安全", "/security");
        title(box, "本机偏好", 15, GOLD, 15);
        Switch wide = new Switch(this);
        wide.setText("小镇优先横屏");
        wide.setTextColor(PAPER);
        wide.setChecked(prefs.getBoolean("wide", false));
        wide.setOnCheckedChangeListener((v, on) -> prefs.edit().putBoolean("wide", on).apply());
        wide.setPadding(dp(6),dp(10),dp(6),dp(10));
        wide.setMinHeight(dp(48));
        box.addView(wide,-1,-2);
        Switch light = new Switch(this);
        light.setText("从首页进入小镇时优先用轻量地图");
        light.setTextColor(PAPER);
        light.setChecked(lite);
        light.setPadding(dp(6),dp(10),dp(6),dp(10));
        light.setMinHeight(dp(48));
        light.setOnCheckedChangeListener((v, on) -> {
            prefs.edit().putBoolean("lite", on).apply();
            menu();
        });
        box.addView(light,-1,-2);
        reminder = control(box, "", false, this::reminderDialog);
        reminderLabel();
        title(box, "本机提醒按手机时间发送，可能受省电设置影响。小镇中按系统返回键可调出此页。", 13, FROST, 5);
    }

    String clock(int time) { return String.format(Locale.ROOT, "%02d:%02d",time/60,time%60); }
    void reminderLabel() {
        int now = Reminder.minute(this);
        if (reminder != null) reminder.setText(now < 0 ? "设置每日提醒" :
            "每日 " + clock(now) + (Reminder.permitted(this) ? " 提醒我" : " · 通知已关闭"));
    }

    void reminderDialog() {
        int t = Reminder.minute(this);
        int start = t < 0 ? 1200 : t;
        AlertDialog.Builder dialog = new AlertDialog.Builder(this).setTitle("每日回访")
            .setMessage("在这台手机上提醒你看看冬枝。提醒不读取来信，关闭应用后也可收到。")
            .setPositiveButton("选择时间", (d,x) -> new TimePickerDialog(this,
                (picker,h,m) -> enable(h*60+m),start/60,start%60,true).show())
            .setNegativeButton("取消",null);
        if (t >= 0) dialog.setNeutralButton("关闭提醒", (d,x) -> {Reminder.set(this,-1); reminderLabel();});
        dialog.show();
    }

    void enable(int time) {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            pending = time;
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 4);
        } else saveReminder(time);
    }

    void saveReminder(int time) {
        if (time < 0) return;
        if (!Reminder.permitted(this)) {
            new AlertDialog.Builder(this).setTitle("未启用通知").setMessage("请在系统设置中允许通知后再设置提醒。")
                .setPositiveButton("系统设置", (d,x) -> startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()))).setNegativeButton("取消", null).show();
            return;
        }
        Reminder.set(this,time);
        reminderLabel();
        say("每天 " + clock(time) + " 提醒你");
    }

    @Override public void onRequestPermissionsResult(int code,String[] p,int[] grant) {
        super.onRequestPermissionsResult(code,p,grant);
        if (code == 4) {
            saveReminder(pending);
            pending = -1;
        }
    }
    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putInt("pending",pending);
    }
    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (Reminder.OPEN.equals(i.getAction())) {
            if (started) new AlertDialog.Builder(this).setTitle("前往通知中心？").setMessage("离开前请先保存当前内容。")
                .setNegativeButton("留下",null).setPositiveButton("前往",(d,x)->go(ALERTS)).show();
            else go(ALERTS);
        }
    }
    @Override protected void onActivityResult(int code, int result, Intent i) {
        super.onActivityResult(code,result,i);
        if (files != null) files.result(code,result,i);
    }
    @Override public void onBackPressed() {
        if (!visible()) { moveTaskToBack(true); return; }
        if (!game && web.canGoBack()) web.goBack();
        else menu();
    }
    @Override protected void onPause() {
        active = false;
        if (web != null) web.onPause();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        active = true;
        if (web != null && visible()) web.onResume();
        reminderLabel();
        display();
    }
    @Override protected void onDestroy() {
        disposeRenderer();
        super.onDestroy();
    }
}
