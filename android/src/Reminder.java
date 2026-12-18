package com.daott.everpine;

import android.app.*;
import android.content.*;
import java.util.Calendar;

public final class Reminder extends BroadcastReceiver {
    static final String OPEN = "com.daott.everpine.OPEN_REMINDERS";
    static final String CHANNEL = "daily";
    private static final String ALARM = "com.daott.everpine.DAILY";
    static final int FLAGS = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;

    static boolean permitted(Context c) {
        NotificationManager n = c.getSystemService(NotificationManager.class);
        NotificationChannel ch = n.getNotificationChannel(CHANNEL);
        return n.areNotificationsEnabled() && (ch == null || ch.getImportance() != NotificationManager.IMPORTANCE_NONE);
    }

    static int minute(Context c) {
        return c.getSharedPreferences("settings", 0).getInt("minute", -1);
    }

    static void set(Context c, int time) {
        c.getSharedPreferences("settings", 0).edit().putInt("minute", time).apply();
        schedule(c);
    }

    static void schedule(Context c) {
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        PendingIntent alarm = PendingIntent.getBroadcast(c, 1, new Intent(c, Reminder.class).setAction(ALARM), FLAGS);
        alarms.cancel(alarm);
        int time = minute(c);
        if (time < 0) {
            c.getSystemService(NotificationManager.class).cancel(1);
            return;
        }
        Calendar next = Calendar.getInstance();
        next.set(Calendar.HOUR_OF_DAY, time / 60);
        next.set(Calendar.MINUTE, time % 60);
        next.set(Calendar.SECOND, 0);
        next.set(Calendar.MILLISECOND, 0);
        if (next.getTimeInMillis() <= System.currentTimeMillis()) next.add(Calendar.DATE, 1);
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), alarm);
    }

    @Override public void onReceive(Context c, Intent i) {
        if (minute(c) < 0) return;
        schedule(c);
        if (!ALARM.equals(i.getAction()) || !permitted(c)) return;
        NotificationManager n = c.getSystemService(NotificationManager.class);
        n.createNotificationChannel(new NotificationChannel(CHANNEL, "每日回访", NotificationManager.IMPORTANCE_DEFAULT));
        Intent open = new Intent(c, MainActivity.class).setAction(OPEN).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP);
        Notification notice = new Notification.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_notice).setContentTitle("冬枝").setContentText("今天也来看看你的树吧。")
            .setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c, 2, open, FLAGS)).build();
        try { n.notify(1, notice); } catch (SecurityException ignored) { /* permission changed */ }
    }
}
