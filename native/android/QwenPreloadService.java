package com.blen.oxygengpt;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.NotificationCompat;

public final class QwenPreloadService extends Service {
    private static final String CHANNEL = "oxygen_qwen_runtime";
    private static final int NOTIFICATION_ID = 4103;
    private Thread loader;

    @Override public void onCreate() {
        super.onCreate();
        createChannel();
        Notification notification = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(getApplicationInfo().icon)
            .setContentTitle("OxygenGPT — Qwen3 работает")
            .setContentText("Подготовка локальной модели Qwen3-0.6B")
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
        loader = new Thread(() -> {
            try {
                boolean loaded = LlamaCppPlugin.preloadBundledModel(getApplicationContext());
                Notification done = new NotificationCompat.Builder(this, CHANNEL)
                    .setSmallIcon(getApplicationInfo().icon)
                    .setContentTitle("OxygenGPT — Qwen3 работает")
                    .setContentText(loaded ? "Карим готов. Qwen3 загружена в память." : "Не удалось загрузить Qwen3. Откройте OxygenGPT.")
                    .setOngoing(loaded)
                    .setCategory(NotificationCompat.CATEGORY_SERVICE)
                    .setPriority(NotificationCompat.PRIORITY_LOW)
                    .build();
                ((NotificationManager)getSystemService(NOTIFICATION_SERVICE)).notify(NOTIFICATION_ID, done);
                if (!loaded) stopSelf();
            } catch (Throwable error) {
                stopSelf();
            }
        }, "Oxygen-Qwen3-preload");
        loader.start();
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "OxygenGPT Qwen3", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Статус локальной модели Qwen3");
            channel.setShowBadge(false);
            ((NotificationManager)getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(channel);
        }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) { return START_STICKY; }
    @Override public void onDestroy() { if (loader != null && loader.isAlive()) loader.interrupt(); super.onDestroy(); }
    @Override public IBinder onBind(Intent intent) { return null; }
}
