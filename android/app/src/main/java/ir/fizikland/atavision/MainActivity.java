package ir.fizikland.atavision;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import androidx.appcompat.app.AppCompatActivity;
import androidx.webkit.WebViewAssetLoader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.OutputStream;

/** Standalone 80.8.8. Fixed v80 origin; no storage deletion or automatic migration. */
public class MainActivity extends AppCompatActivity {
    private static final int PICK_FILE = 8088, SAVE_FILE = 8089;
    private static final String HOST = "appassets.androidplatform.net";
    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;
    private final ExportBridge export = new ExportBridge();

    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this); setContentView(webView);
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setAllowFileAccess(false);
        // Required for files explicitly selected through the system picker.
        webView.getSettings().setAllowContentAccess(true);
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        webView.addJavascriptInterface(export, "AtaVisionRoutineAndroid");
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try { startActivityForResult(params.createIntent(), PICK_FILE); }
                catch (Exception e) { fileCallback.onReceiveValue(null); fileCallback=null; notifyUser("بازکردن انتخابگر فایل ممکن نشد."); }
                return true;
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri=request.getUrl();
                if ("https".equals(uri.getScheme()) && HOST.equals(uri.getHost())) return false;
                if ("blob".equals(uri.getScheme()) && !request.isForMainFrame()) return false;
                // Never expose the export bridge to a remote top-level document.
                if (request.isForMainFrame() && ("https".equals(uri.getScheme()) || "http".equals(uri.getScheme()))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } catch (Exception ignored) { notifyUser("مرورگر خارجی در دسترس نیست."); }
                }
                return true;
            }
        });
        webView.loadUrl("https://"+HOST+"/assets/index.html");
    }

    private void notifyUser(String text) { runOnUiThread(()->Toast.makeText(this,text,Toast.LENGTH_LONG).show()); }

    /** Chunked, bounded export to an app-private temporary file, then explicit SAF consent.
     * No file-system path, arbitrary reads or network access is exposed to JavaScript.
     */
    public class ExportBridge {
        private File file;
        private FileOutputStream stream;
        private long expected, written;
        private String name, mime;
        private boolean pending;
        @JavascriptInterface public synchronized boolean beginExport(String requestedName, String requestedMime, long size) {
            if (pending || stream!=null || size<0 || size>256L*1024*1024) return false;
            try {
                file=File.createTempFile("av-export-", ".tmp", getCacheDir());
                stream=new FileOutputStream(file); expected=size; written=0;
                name=(requestedName==null?"AtaVision-backup.json":requestedName).replaceAll("[\\\\/\\p{Cntrl}]","_");
                if(name.length()>180)name=name.substring(0,180);
                mime=requestedMime!=null && requestedMime.matches("[a-zA-Z0-9.+-]+/[a-zA-Z0-9.+-]+")?requestedMime:"application/octet-stream";
                return true;
            } catch(Exception e) { cleanup(); return false; }
        }
        @JavascriptInterface public synchronized boolean appendExportChunk(String base64) {
            if(stream==null || base64==null || base64.length()>65536)return false;
            try {
                byte[] bytes=Base64.decode(base64,Base64.DEFAULT);
                if(written+bytes.length>expected){cleanup();return false;}
                stream.write(bytes);written+=bytes.length;return true;
            } catch(Exception e){cleanup();return false;}
        }
        @JavascriptInterface public synchronized boolean finishExport() {
            if(stream==null || written!=expected){cleanup();return false;}
            try {stream.close();stream=null;pending=true;}
            catch(Exception e){cleanup();return false;}
            runOnUiThread(()->{
                try {
                    Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE,name);
                    startActivityForResult(intent,SAVE_FILE);
                } catch(Exception e){cancelExport();notifyUser("پنجره ذخیره باز نشد؛ فایل ذخیره نشده است.");}
            });
            return true; // queued for user confirmation, not a claim of completed save
        }
        @JavascriptInterface public synchronized void cancelExport(){cleanup();}
        private void cleanup(){
            try{if(stream!=null)stream.close();}catch(Exception ignored){}
            stream=null;if(file!=null)file.delete();file=null;pending=false;
        }
        synchronized void saveTo(Uri uri){
            if(!pending || file==null)return;
            try {
                if(uri==null){notifyUser("ذخیره لغو شد؛ فایل ذخیره نشده است.");return;}
                try(FileInputStream input=new FileInputStream(file);OutputStream output=getContentResolver().openOutputStream(uri,"wt")){
                    if(output==null)throw new java.io.IOException();
                    byte[] buffer=new byte[65536];int count;
                    while((count=input.read(buffer))!=-1)output.write(buffer,0,count);
                    output.flush();
                }
                notifyUser("فایل ذخیره شد.");
            } catch(Exception e){notifyUser("ذخیره فایل کامل نشد؛ دوباره تلاش کنید.");}
            finally{cleanup();}
        }
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request,result,data);
        if(request==PICK_FILE && fileCallback!=null){fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));fileCallback=null;}
        if(request==SAVE_FILE){Uri uri=result==Activity.RESULT_OK && data!=null?data.getData():null;new Thread(()->export.saveTo(uri)).start();}
    }
    @Override public void onBackPressed(){if(webView!=null && webView.canGoBack())webView.goBack();else super.onBackPressed();}
    @Override protected void onDestroy(){
        if(fileCallback!=null){fileCallback.onReceiveValue(null);fileCallback=null;}
        export.cancelExport();if(webView!=null){webView.removeJavascriptInterface("AtaVisionRoutineAndroid");webView.destroy();webView=null;}
        super.onDestroy();
    }
}
