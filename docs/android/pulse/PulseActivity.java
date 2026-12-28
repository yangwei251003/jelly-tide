package io.jellytide.tidewave;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebSettings;
import android.webkit.WebViewClient;
public final class PulseActivity extends Activity {
  private WebView view;
  @Override public void onCreate(Bundle b) {
    super.onCreate(b);
    view = new WebView(this);
    WebSettings s = view.getSettings();
    s.setBlockNetworkLoads(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setUseWideViewPort(true);
    view.setWebViewClient(new WebViewClient());
    setContentView(view);
    view.loadUrl("file:///android_asset/play.html");
  }
  @Override protected void onPause() { super.onPause(); view.onPause(); }
  @Override protected void onResume() { super.onResume(); view.onResume(); }
  @Override protected void onDestroy() { view.destroy(); super.onDestroy(); }
}
