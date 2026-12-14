package com.monitoreis.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.http.SslCertificate;
import android.net.http.SslError;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.SslErrorHandler;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.net.URI;
import java.security.MessageDigest;
import java.security.cert.X509Certificate;

public class MainActivity extends Activity {
    private static final String PREFS = "monitoreis";

    private WebView webView;
    private SharedPreferences prefs;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#04060C"));

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(14), dp(8), dp(10), dp(8));
        bar.setBackgroundColor(Color.parseColor("#070C16"));

        TextView title = new TextView(this);
        title.setText("MONITOREIS");
        title.setTextColor(Color.parseColor("#38E8FF"));
        title.setTextSize(12);
        title.setLetterSpacing(0.22f);
        bar.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        TextView server = new TextView(this);
        server.setText("Servidor");
        server.setTextColor(Color.parseColor("#9FB6D6"));
        server.setTextSize(12);
        server.setPadding(dp(12), dp(6), dp(6), dp(6));
        server.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                showServerDialog();
            }
        });
        bar.addView(server);

        root.addView(
                bar,
                new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#04060C"));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUserAgentString(settings.getUserAgentString() + " MonitoreisApp/0.1");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                SslCertificate certificate = error.getCertificate();
                X509Certificate x509 = certificate == null ? null : certificate.getX509Certificate();
                String expected = prefs.getString("fingerprint", "");
                String actual = x509 == null ? "" : sha256(x509);

                if (expected != null && expected.length() > 0 && expected.equalsIgnoreCase(actual)) {
                    handler.proceed();
                    return;
                }

                handler.cancel();
                showMessage(
                        "Certificado no confiable",
                        "La huella TLS no coincide con la guardada para este PC. "
                                + "Vuelve a configurar el servidor con la URL del QR.");
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                try {
                    URI target = URI.create(url);
                    String host = prefs.getString("host", "");
                    if (host != null && host.equalsIgnoreCase(target.getHost())) return false;
                } catch (Exception ignored) {
                    return true;
                }
                return true;
            }
        });

        webView.setOnLongClickListener(new View.OnLongClickListener() {
            @Override
            public boolean onLongClick(View view) {
                showServerDialog();
                return true;
            }
        });

        root.addView(
                webView,
                new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        setContentView(root);

        getWindow().setStatusBarColor(Color.parseColor("#04060C"));
        getWindow().setNavigationBarColor(Color.parseColor("#04060C"));

        String url = prefs.getString("url", "");
        if (url == null || url.length() == 0) {
            showServerDialog();
        } else {
            webView.loadUrl(url);
        }
    }

    private void showServerDialog() {
        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setPadding(dp(20), dp(8), dp(20), dp(0));

        final EditText urlInput = new EditText(this);
        urlInput.setHint("https://192.168.1.50:7443/?pair=...&fp=...");
        urlInput.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        urlInput.setText(prefs.getString("url", ""));
        urlInput.setSingleLine(false);
        container.addView(urlInput);

        final EditText fpInput = new EditText(this);
        fpInput.setHint("Huella TLS SHA-256 (hex)");
        fpInput.setInputType(InputType.TYPE_CLASS_TEXT);
        fpInput.setText(prefs.getString("fingerprint", ""));
        fpInput.setSingleLine(true);
        container.addView(fpInput);

        TextView hint = new TextView(this);
        hint.setText(
                "Pega la URL completa del QR. La huella se extrae del parámetro fp o se pega aparte. "
                        + "Mantén pulsada la pantalla para cambiar de servidor.");
        hint.setTextColor(Color.parseColor("#8092B1"));
        hint.setTextSize(11);
        hint.setPadding(0, dp(8), 0, 0);
        container.addView(hint);

        final AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Servidor Monitoreis")
                .setView(container)
                .setNegativeButton("Cancelar", null)
                .setPositiveButton("Guardar", null)
                .create();

        dialog.setOnShowListener(new DialogInterface.OnShowListener() {
            @Override
            public void onShow(DialogInterface ignored) {
                dialog.getButton(AlertDialog.BUTTON_POSITIVE)
                        .setOnClickListener(new View.OnClickListener() {
                            @Override
                            public void onClick(View view) {
                                String url = urlInput.getText().toString().trim();
                                String fingerprint = fpInput.getText().toString().trim()
                                        .toLowerCase()
                                        .replace(":", "");

                                if (!url.startsWith("https://")) {
                                    showMessage(
                                            "URL inválida",
                                            "El agente usa HTTPS. La URL debe empezar por https://");
                                    return;
                                }

                                try {
                                    URI uri = URI.create(url);
                                    String host = uri.getHost();
                                    if (host == null) {
                                        showMessage("URL inválida", "No se pudo leer el host.");
                                        return;
                                    }

                                    if (fingerprint.length() == 0 && uri.getQuery() != null) {
                                        for (String part : uri.getQuery().split("&")) {
                                            if (part.startsWith("fp=")) {
                                                fingerprint = part.substring(3)
                                                        .toLowerCase()
                                                        .replace(":", "");
                                            }
                                        }
                                    }

                                    if (fingerprint.length() != 64) {
                                        showMessage(
                                                "Falta la huella TLS",
                                                "Usa la URL del QR (incluye fp=) o pega la huella "
                                                        + "SHA-256 de 64 caracteres.");
                                        return;
                                    }

                                    prefs.edit()
                                            .putString("url", url)
                                            .putString("fingerprint", fingerprint)
                                            .putString("host", host)
                                            .apply();
                                    dialog.dismiss();
                                    webView.loadUrl(url);
                                } catch (Exception error) {
                                    showMessage("URL inválida", String.valueOf(error.getMessage()));
                                }
                            }
                        });
            }
        });

        dialog.show();
    }

    private void showMessage(String title, String message) {
        new AlertDialog.Builder(this)
                .setTitle(title)
                .setMessage(message)
                .setPositiveButton("Entendido", null)
                .show();
    }

    private static String sha256(X509Certificate certificate) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(certificate.getEncoded());
            StringBuilder builder = new StringBuilder(hash.length * 2);
            for (byte value : hash) {
                builder.append(String.format("%02x", value));
            }
            return builder.toString();
        } catch (Exception error) {
            return "";
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        super.onBackPressed();
    }
}
