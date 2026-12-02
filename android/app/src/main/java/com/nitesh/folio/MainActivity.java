package com.nitesh.folio;

import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;

import org.json.JSONObject;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Native shell for Folio.
 *
 * The web app (index.html, app.js, ...) is bundled in assets/www and served from
 * https://appassets.androidplatform.net via {@link WebViewAssetLoader}. A real https origin
 * (instead of file://) gives IndexedDB, clipboard and other secure-context APIs, so notes
 * persist in the app's private storage exactly like the PWA.
 *
 * Browser features a WebView lacks (file downloads, Web Share, file pickers, the system back
 * button) are bridged through {@link Bridge}, exposed to JavaScript as {@code window.FolioAndroid}.
 */
public class MainActivity extends AppCompatActivity {

    private static final String HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + HOST + "/www/index.html";
    private static final int COLOR_DARK = Color.parseColor("#0E0F12");
    private static final int COLOR_LIGHT = Color.parseColor("#F7F4EE");

    private WebView webView;
    private View root;

    // File picker (import .md / backup .json)
    private ValueCallback<Uri[]> pendingFileCallback;
    private ActivityResultLauncher<Intent> filePicker;

    // Save-as (export .md / backup .json)
    private String pendingSaveContent;
    private ActivityResultLauncher<Intent> fileSaver;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Draw edge-to-edge on every API level; insets are applied as padding below.
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        setContentView(R.layout.activity_main);
        root = findViewById(R.id.root);
        webView = findViewById(R.id.webview);

        applyWindowInsets();
        registerActivityResults();
        configureWebView();
        registerBackHandler();

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    /** Pads the content for status bar, navigation bar, display cutout and the keyboard. */
    private void applyWindowInsets() {
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
            return WindowInsetsCompat.CONSUMED;
        });
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView() {
        WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);        // localStorage (preferences)
        s.setAllowFileAccess(false);         // assets are served over https, not file://
        s.setAllowContentAccess(false);
        s.setSupportMultipleWindows(false);  // target=_blank links go through shouldOverrideUrlLoading
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setTextZoom(100);                  // keep the designed typography regardless of system font size

        webView.setBackgroundColor(COLOR_DARK);
        webView.addJavascriptInterface(new Bridge(), "FolioAndroid");

        webView.setWebViewClient(new WebViewClientCompat() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(@NonNull WebView view, @NonNull WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (HOST.equals(uri.getHost())) return false; // in-app navigation (hash routes)
                openExternally(uri);                          // web links open in the browser
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (pendingFileCallback != null) pendingFileCallback.onReceiveValue(null);
                pendingFileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*"); // .md has no reliable MIME type on Android
                if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                }
                try {
                    filePicker.launch(intent);
                } catch (ActivityNotFoundException e) {
                    pendingFileCallback = null;
                    return false;
                }
                return true;
            }
        });
    }

    private void registerActivityResults() {
        filePicker = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            if (pendingFileCallback == null) return;
            Uri[] uris = null;
            Intent data = result.getData();
            if (result.getResultCode() == RESULT_OK && data != null) {
                ClipData clip = data.getClipData();
                if (clip != null) {
                    uris = new Uri[clip.getItemCount()];
                    for (int i = 0; i < clip.getItemCount(); i++) uris[i] = clip.getItemAt(i).getUri();
                } else if (data.getData() != null) {
                    uris = new Uri[]{data.getData()};
                }
            }
            pendingFileCallback.onReceiveValue(uris);
            pendingFileCallback = null;
        });

        fileSaver = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
            String content = pendingSaveContent;
            pendingSaveContent = null;
            Intent data = result.getData();
            if (result.getResultCode() != RESULT_OK || data == null || data.getData() == null || content == null) return;
            try (OutputStream out = getContentResolver().openOutputStream(data.getData(), "wt")) {
                if (out == null) throw new IllegalStateException("No output stream");
                out.write(content.getBytes(StandardCharsets.UTF_8));
                jsToast("Saved");
            } catch (Exception e) {
                jsToast("Could not save file");
            }
        });
    }

    /** System back: close an open sheet first, then walk hash history, then leave the app. */
    private void registerBackHandler() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                webView.evaluateJavascript("window.folioHandleBack ? window.folioHandleBack() : false", handled -> {
                    if ("true".equals(handled)) return;
                    if (webView.canGoBack()) {
                        webView.goBack();
                    } else {
                        setEnabled(false);
                        getOnBackPressedDispatcher().onBackPressed();
                        setEnabled(true);
                    }
                });
            }
        });
    }

    private void openExternally(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "No app can open this link", Toast.LENGTH_SHORT).show();
        }
    }

    private void jsToast(String message) {
        webView.evaluateJavascript("window.folioToast && window.folioToast(" + JSONObject.quote(message) + ")", null);
    }

    private void applyTheme(boolean dark) {
        int color = dark ? COLOR_DARK : COLOR_LIGHT;
        root.setBackgroundColor(color);
        webView.setBackgroundColor(color);
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setAppearanceLightStatusBars(!dark);
        c.setAppearanceLightNavigationBars(!dark);
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.removeJavascriptInterface("FolioAndroid");
            webView.destroy();
        }
        super.onDestroy();
    }

    /**
     * Methods callable from JavaScript as window.FolioAndroid.*.
     * They run on a background binder thread, so UI work is posted to the main thread.
     */
    private final class Bridge {

        /** Opens the system "Save as" picker and writes text to the chosen file. */
        @JavascriptInterface
        public void saveFile(String fileName, String mimeType, String content) {
            runOnUiThread(() -> {
                pendingSaveContent = content;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(mimeType == null || mimeType.isEmpty() ? "text/plain" : mimeType);
                intent.putExtra(Intent.EXTRA_TITLE, fileName);
                try {
                    fileSaver.launch(intent);
                } catch (ActivityNotFoundException e) {
                    pendingSaveContent = null;
                    jsToast("No file manager available");
                }
            });
        }

        /** Shares a note's Markdown through the Android share sheet. */
        @JavascriptInterface
        public void share(String title, String text) {
            runOnUiThread(() -> {
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_SUBJECT, title);
                send.putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(send, title));
            });
        }

        @JavascriptInterface
        public void copy(String text) {
            runOnUiThread(() -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("Folio", text));
            });
        }

        /** Keeps status/navigation bar colours in sync with the in-app theme ("dark" | "light"). */
        @JavascriptInterface
        public void setTheme(String theme) {
            runOnUiThread(() -> applyTheme(!"light".equals(theme)));
        }

        @JavascriptInterface
        public String version() {
            return BuildConfig.VERSION_NAME;
        }
    }
}
