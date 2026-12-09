package com.example;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

public class MainActivity extends Activity {
  private static final String VIRTUAL_HOST = "silentconnect.local";
  private static final String START_URL = "https://" + VIRTUAL_HOST + "/index.html";
  private WebView webView;

  @SuppressLint("SetJavaScriptEnabled")
  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);

    webView = new WebView(this);
    webView.setBackgroundColor(Color.BLACK);

    WebSettings settings = webView.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    settings.setMediaPlaybackRequiresUserGesture(false);
    settings.setAllowFileAccess(false);

    final AssetManager assets = getAssets();
    webView.setWebViewClient(
        new WebViewClient() {
          @Override
          public WebResourceResponse shouldInterceptRequest(
              WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (uri == null || !VIRTUAL_HOST.equalsIgnoreCase(uri.getHost())) {
              return super.shouldInterceptRequest(view, request);
            }
            String path = uri.getPath();
            if (path == null || path.equals("/") || path.isEmpty()) {
              path = "/index.html";
            }
            if (path.startsWith("/")) {
              path = path.substring(1);
            }
            String assetPath = "www/" + path;
            try {
              InputStream stream = assets.open(assetPath);
              Map<String, String> headers = new HashMap<>();
              headers.put("Access-Control-Allow-Origin", "*");
              return new WebResourceResponse(
                  guessMimeType(assetPath), "UTF-8", 200, "OK", headers, stream);
            } catch (IOException notFound) {
              if (!assetPath.contains(".")) {
                try {
                  InputStream fallback = assets.open("www/index.html");
                  return new WebResourceResponse(
                      "text/html",
                      "UTF-8",
                      200,
                      "OK",
                      Collections.emptyMap(),
                      fallback);
                } catch (IOException ignored) {
                  // fall through
                }
              }
              return super.shouldInterceptRequest(view, request);
            }
          }
        });

    setContentView(webView);
    if (savedInstanceState != null) {
      webView.restoreState(savedInstanceState);
    } else {
      webView.loadUrl(START_URL);
    }
  }

  @Override
  protected void onSaveInstanceState(Bundle outState) {
    super.onSaveInstanceState(outState);
    if (webView != null) {
      webView.saveState(outState);
    }
  }

  @Override
  protected void onPause() {
    super.onPause();
    if (webView != null) {
      webView.onPause();
    }
  }

  @Override
  protected void onResume() {
    super.onResume();
    if (webView != null) {
      webView.onResume();
    }
  }

  @Override
  protected void onDestroy() {
    if (webView != null) {
      webView.destroy();
    }
    super.onDestroy();
  }

  private static String guessMimeType(String path) {
    String lower = path.toLowerCase(Locale.US);
    if (lower.endsWith(".html")) return "text/html";
    if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript";
    if (lower.endsWith(".css")) return "text/css";
    if (lower.endsWith(".json")) return "application/json";
    if (lower.endsWith(".png")) return "image/png";
    if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
    if (lower.endsWith(".svg")) return "image/svg+xml";
    if (lower.endsWith(".mp3")) return "audio/mpeg";
    if (lower.endsWith(".ttf")) return "font/ttf";
    if (lower.endsWith(".woff2")) return "font/woff2";
    return "application/octet-stream";
  }
}
