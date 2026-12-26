package com.fitcore.coach;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.service.notification.StatusBarNotification;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

/** La notificación del aviso de agua, con los botones «Sí» y «No» que se responden sin abrir la app. */
final class WaterNotifications {
    static final String EXTRA_ID = "fitcoach.water.id";
    static final String EXTRA_TITLE = "fitcoach.water.title";
    static final String EXTRA_BODY = "fitcoach.water.body";
    static final String EXTRA_DRANK = "fitcoach.water.drank";
    /** Tocar el aviso abre la app en Estadísticas con la pregunta. */
    static final String ACTION_OPEN = "com.fitcore.coach.WATER_OPEN";
    static final String ACTION_ANSWER = "com.fitcore.coach.WATER_ANSWER";

    private static final String CHANNEL_ID = "water_reminders";
    private static final int ACCENT_COLOR = 0xFFFF7900;
    /** Cada aviso usa tres códigos propios: tocar, «Sí» y «No». */
    private static final int YES_OFFSET = 100_000;
    private static final int NO_OFFSET = 200_000;
    private static final int OPEN_OFFSET = 300_000;

    private WaterNotifications() {}

    private static PendingIntent answer(Context context, int id, boolean drank) {
        Intent intent = new Intent(context, WaterActionReceiver.class).setAction(ACTION_ANSWER);
        intent.putExtra(EXTRA_ID, id);
        intent.putExtra(EXTRA_DRANK, drank);
        int code = id + (drank ? YES_OFFSET : NO_OFFSET);
        return PendingIntent.getBroadcast(context, code, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    @SuppressLint("MissingPermission")
    static void show(Context context, int id, String title, String body) {
        NotificationManagerCompat manager = NotificationManagerCompat.from(context);
        if (!manager.areNotificationsEnabled()) return;

        // Importancia alta: la notificación aparece arriba con los botones a la vista, sin tener que desplegarla.
        NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Agua", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Avisos para tomar agua");
        manager.createNotificationChannel(channel);

        Intent open = new Intent(context, MainActivity.class).setAction(ACTION_OPEN);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openIntent = PendingIntent.getActivity(context, id + OPEN_OFFSET, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_fitcore)
            .setColor(ACCENT_COLOR)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(openIntent)
            .addAction(0, "Sí", answer(context, id, true))
            .addAction(0, "No", answer(context, id, false));
        manager.notify(id, builder.build());
    }

    /** Quita de la barra los avisos de agua sin responder; devuelve cuántos había. */
    static int dismissShown(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        int count = 0;
        for (StatusBarNotification shown : manager.getActiveNotifications()) {
            if (!CHANNEL_ID.equals(shown.getNotification().getChannelId())) continue;
            // El resumen del grupo que arma Android no es un aviso propio: no cuenta como pregunta.
            if ((shown.getNotification().flags & Notification.FLAG_GROUP_SUMMARY) != 0) continue;
            manager.cancel(shown.getId());
            count++;
        }
        return count;
    }
}
