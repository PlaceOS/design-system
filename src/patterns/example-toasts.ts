import { dismissToast, notify, toasts } from '../common/notifications';

function openJobs() {
    location.hash = 'jobs';
}

export function notifyJob(failed: boolean, message: string) {
    // The queue already announces changes while it is visible.
    if (location.hash !== '#jobs') {
        notify(failed ? 'error' : 'success', message, 'View jobs', openJobs);
    }
}

// Local previews can reset without removing a background job's notification.
export function clearToasts(source: 'page' | 'jobs') {
    for (const toast of toasts()) {
        const is_job = toast.on_action === openJobs;
        if (is_job === (source === 'jobs')) dismissToast(toast.id);
    }
}
