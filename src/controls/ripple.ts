/** One listener pair covers flat actions in the app and in CDK overlays. */
export function installRipple(doc: Document) {
    const reduced = doc.defaultView.matchMedia(
        '(prefers-reduced-motion: reduce)',
    );
    const controller = new AbortController();
    const timers = new WeakMap<HTMLElement, number>();

    function press(event: MouseEvent) {
        const keyboard = event.type === 'click';
        if (reduced.matches || event.button !== 0 || (keyboard && event.detail))
            return;
        const target = event.target;
        if (!(target instanceof Element)) return;
        const host = target.closest<HTMLElement>(
            'button, a[href], summary, [role="menuitem"], [role="option"], [ripple]',
        );
        if (
            !host?.closest('.placeos-ui') ||
            host.matches('[btn]:not(.quiet)') ||
            host.closest(':disabled, [aria-disabled="true"], [inert]')
        )
            return;

        // Leave custom controls that already draw a ::before indicator alone.
        // Reading the style after removing the class also restarts a rapid press.
        host.classList.remove('rippling');
        if (getComputedStyle(host, '::before').content !== 'none') return;
        const box = host.getBoundingClientRect();
        host.style.setProperty(
            '--ripple-x',
            keyboard
                ? '50%'
                : event.clientX - box.left - host.clientLeft + 'px',
        );
        host.style.setProperty(
            '--ripple-y',
            keyboard ? '50%' : event.clientY - box.top - host.clientTop + 'px',
        );
        host.classList.add('rippling');
        window.clearTimeout(timers.get(host));
        // Match the 500 ms ripple in controls.css, including cancelled animations.
        timers.set(
            host,
            window.setTimeout(() => {
                host.classList.remove('rippling');
                host.style.removeProperty('--ripple-x');
                host.style.removeProperty('--ripple-y');
                timers.delete(host);
            }, 500),
        );
    }
    const options = { capture: true, passive: true, signal: controller.signal };
    doc.addEventListener('pointerdown', press, options);
    doc.addEventListener('click', press, options);
    return () => controller.abort();
}
