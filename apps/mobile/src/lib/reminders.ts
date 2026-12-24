import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { Task } from './crm';
import { api } from './api';
import type { FollowUp } from './follow-ups';
import i18n, { currentLang } from './i18n';
import { onSent } from './outbox';
import { pushState } from './push';
import { nextReminders, type Reminder } from './reminder-times';

/**
 * Reminders this phone gives by itself, on the minute and without a
 * connection: tasks with a time, and messages whose day has come. Where the
 * server's own notifications reach the phone, those are enough, and these
 * are taken off so nothing is said twice.
 */
let on = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> = Promise.resolve();

async function set() {
  if (!on) return;
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted' || (await pushState().catch(() => 'off')) === 'on') return Notifications.cancelAllScheduledNotificationsAsync();
  const [tasks, followUps] = await Promise.all([api<Task[]>('/tasks'), api<FollowUp[]>('/follow-ups').catch(() => [])]);
  if (!on) return;
  const words = (r: Reminder) => (r.kind === 'task' ? { title: r.title, body: r.name ?? undefined } : { title: i18n.t('followUps.notify', { name: r.name || i18n.t('leads.unknown') }), body: i18n.t('followUps.notifyBody') });
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: currentLang() === 'ar' ? 'العملاء والتنبيهات' : 'Leads and alerts', importance: Notifications.AndroidImportance.HIGH, lightColor: '#2563EB' });
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const r of nextReminders(tasks, followUps)) {
    await Notifications.scheduleNotificationAsync({
      content: { ...words(r), sound: true, data: { url: r.leadId ? `/leads?lead=${encodeURIComponent(r.leadId)}` : '/leads?view=tasks' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: 'default' },
    });
  }
}

/** Soon, once, however many things changed: what it does not manage now it does the next time. */
export function refreshReminders() {
  if (!on) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    running = running.then(set).catch(() => undefined);
  }, 1500);
}

/** While someone is signed in; signed out, nothing of theirs is said on this phone. */
export function startReminders(): () => void {
  on = true;
  refreshReminders();
  const app = AppState.addEventListener('change', (s) => s === 'active' && refreshReminders());
  const sent = onSent((path) => /^\/(tasks|leads|follow-ups)\b/.test(path) && refreshReminders());
  return () => {
    on = false;
    clearTimeout(timer);
    app.remove();
    sent();
    running = running.then(() => Notifications.cancelAllScheduledNotificationsAsync()).catch(() => undefined);
  };
}
