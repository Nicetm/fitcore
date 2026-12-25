package com.fitcore.coach;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Avisos de agua del teléfono: la lista programada y las respuestas «Sí» / «No» dadas desde la notificación.
 * Todo vive en SharedPreferences para funcionar con la app cerrada y sobrevivir al reinicio del teléfono.
 */
final class WaterReminderStore {
    private static final String PREFERENCES = "fitcoach_water_reminders";
    private static final String REMINDERS = "reminders";
    private static final String ANSWERS = "answers";

    private WaterReminderStore() {}

    private static SharedPreferences preferences(Context context) {
        return context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
    }

    private static JSONArray read(Context context, String key) {
        try {
            return new JSONArray(preferences(context).getString(key, "[]"));
        } catch (JSONException error) {
            return new JSONArray();
        }
    }

    private static void write(Context context, String key, JSONArray value) {
        preferences(context).edit().putString(key, value.toString()).apply();
    }

    /** Alarma de un aviso: se identifica por el id y por un dato propio, para poder cancelarla igual que se creó. */
    private static PendingIntent alarmIntent(Context context, JSONObject reminder) throws JSONException {
        int id = reminder.getInt("id");
        Intent intent = new Intent(context, WaterAlarmReceiver.class);
        intent.setData(Uri.parse("fitcoach://water/" + id));
        intent.putExtra(WaterNotifications.EXTRA_ID, id);
        intent.putExtra(WaterNotifications.EXTRA_TITLE, reminder.optString("title"));
        intent.putExtra(WaterNotifications.EXTRA_BODY, reminder.optString("body"));
        return PendingIntent.getBroadcast(context, id, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static void setAlarm(Context context, JSONObject reminder) throws JSONException {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        // Aproximada y permitida con el teléfono en reposo: un aviso de agua no necesita la hora exacta ni el permiso de alarmas.
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, reminder.getLong("at"), alarmIntent(context, reminder));
    }

    private static void cancelAlarm(Context context, JSONObject reminder) throws JSONException {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        alarms.cancel(alarmIntent(context, reminder));
    }

    /** Reemplaza los avisos programados por `reminders` (cada uno con id, at en milisegundos, day, title y body). */
    static synchronized void replace(Context context, JSONArray reminders) throws JSONException {
        JSONArray previous = read(context, REMINDERS);
        for (int index = 0; index < previous.length(); index++) {
            cancelAlarm(context, previous.getJSONObject(index));
        }
        long now = System.currentTimeMillis();
        JSONArray upcoming = new JSONArray();
        for (int index = 0; index < reminders.length(); index++) {
            JSONObject reminder = reminders.getJSONObject(index);
            if (reminder.getLong("at") <= now) continue;
            setAlarm(context, reminder);
            upcoming.put(reminder);
        }
        write(context, REMINDERS, upcoming);
    }

    /** Vuelve a programar los avisos que quedan, por ejemplo después de reiniciar el teléfono. */
    static synchronized void restore(Context context) throws JSONException {
        long now = System.currentTimeMillis();
        JSONArray stored = read(context, REMINDERS);
        for (int index = 0; index < stored.length(); index++) {
            JSONObject reminder = stored.getJSONObject(index);
            if (reminder.getLong("at") > now) setAlarm(context, reminder);
        }
    }

    /**
     * Guarda la respuesta del aviso. Con «Sí» el vaso ya cuenta para la meta del día, así que se cancela el último aviso
     * que quedaba ese día: hay un aviso por cada vaso que falta.
     */
    static synchronized void recordAnswer(Context context, int reminderId, boolean drank) throws JSONException {
        long now = System.currentTimeMillis();
        JSONArray answers = read(context, ANSWERS);
        answers.put(new JSONObject().put("at", now).put("drank", drank));
        write(context, ANSWERS, answers);
        if (drank) dropLastUpcomingOfSameDay(context, reminderId, now);
    }

    private static void dropLastUpcomingOfSameDay(Context context, int reminderId, long now) throws JSONException {
        JSONArray stored = read(context, REMINDERS);
        String day = null;
        for (int index = 0; index < stored.length(); index++) {
            JSONObject reminder = stored.getJSONObject(index);
            if (reminder.getInt("id") == reminderId) day = reminder.optString("day");
        }
        if (day == null) return;
        int last = -1;
        long lastAt = 0;
        for (int index = 0; index < stored.length(); index++) {
            JSONObject reminder = stored.getJSONObject(index);
            long at = reminder.getLong("at");
            if (day.equals(reminder.optString("day")) && at > now && at > lastAt) {
                last = index;
                lastAt = at;
            }
        }
        if (last < 0) return;
        cancelAlarm(context, stored.getJSONObject(last));
        JSONArray kept = new JSONArray();
        for (int index = 0; index < stored.length(); index++) {
            if (index != last) kept.put(stored.getJSONObject(index));
        }
        write(context, REMINDERS, kept);
    }

    /** Respuestas dadas con la app cerrada. Se entregan una sola vez. */
    static synchronized JSONArray takeAnswers(Context context) {
        JSONArray answers = read(context, ANSWERS);
        write(context, ANSWERS, new JSONArray());
        return answers;
    }
}
