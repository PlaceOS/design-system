import { expect, test } from '@playwright/test';

test('body and control text follow the root font size', async ({ page }) => {
    await page.goto('/#buttons');
    const action = page.getByRole('button', {
        name: 'View details',
        disabled: false,
    });
    await expect(action).toHaveCSS('font-size', '14px');
    await page.addStyleTag({ content: 'html {font-size:24px}' });
    await expect(action).toHaveCSS('font-size', '21px');
    await expect(page.locator('body')).toHaveCSS('font-size', '21px');
    await page.goto('/#accessibility');
    await page.getByRole('button', { name: 'Touch', exact: true }).click();
    await page.getByRole('button', { name: '200%' }).click();
    await expect(page.getByRole('textbox')).toHaveCSS('font-size', '48px');
});

test('the stack keeps a focused action visible until focus leaves or its toast closes', async ({
    page,
}) => {
    await page.setViewportSize({ width: 360, height: 240 });
    await page.goto('/#feedback');
    const show = page.getByRole('button', { name: 'Show error toast' });
    const stack = page.getByRole('region', { name: 'Notifications' });
    const actions = stack.getByRole('button', { name: 'Dismiss' });
    // Simulate new messages arriving without shifting keyboard focus to the trigger.
    await show.evaluate((button: HTMLButtonElement) => button.click());
    await actions.first().focus();
    await show.evaluate((button: HTMLButtonElement) => {
        button.click();
        button.click();
    });
    await expect(actions).toHaveCount(3);
    await expect(actions.first()).toBeFocused();
    await expect(actions.first()).toBeInViewport({ ratio: 1 });
    await show.focus();
    await expect(actions.last()).toBeInViewport({ ratio: 1 });
    await actions.first().focus();
    await show.evaluate((button: HTMLButtonElement) => button.click());
    await expect(stack.locator('.toast-leave')).toHaveCount(0);
    await expect(actions.last()).toBeInViewport({ ratio: 1 });
});

test('an older toast leaving keeps the first line or the focused action visible', async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 220 });
    await page.goto('/#feedback');
    await page.addStyleTag({ content: 'html {font-size:24px}' });
    const show = page.getByRole('button', { name: 'Show error toast' });
    const stack = page.getByRole('region', { name: 'Notifications' });
    const actions = stack.getByRole('button', { name: 'Dismiss' });
    const add = () =>
        show.evaluate((button: HTMLButtonElement) => button.click());
    for (let i = 0; i < 3; i++) await add();
    await expect(actions).toHaveCount(3);
    await add();
    const newest = stack.locator('.toast-message').last();
    await expect(stack.locator('.toast-leave, .toast-enter')).toHaveCount(0);
    const bounds = await newest.evaluate((el) => {
        const viewport = el.closest('[role=region]')!.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        return {
            offset: box.top - viewport.top,
            overflow: box.height - viewport.height,
        };
    });
    expect(bounds.overflow).toBeGreaterThan(0);
    expect(bounds.offset).toBeGreaterThanOrEqual(-1);
    expect(bounds.offset).toBeLessThan(12);
    await actions.nth(1).focus();
    await add();
    await expect(actions.first()).toBeFocused();
    await expect(actions.first()).toBeInViewport({ ratio: 1 });
});

test('toast expiry preserves a reading position and reveals the previous error', async ({
    page,
}) => {
    await page.clock.install();
    await page.setViewportSize({ width: 320, height: 220 });
    await page.goto('/#feedback');
    await page.addStyleTag({ content: 'html {font-size:24px}' });
    const stack = page.getByRole('region', { name: 'Notifications' });
    const show = (tone: string) =>
        page
            .getByRole('button', { name: 'Show ' + tone + ' toast' })
            .evaluate((button: HTMLButtonElement) => button.click());
    await show('success');
    await show('error');
    await expect(stack).toHaveAttribute('tabindex', '0');
    const error = stack.locator('.toast.error').last();
    const offset = () =>
        error.evaluate(
            (el) =>
                el.getBoundingClientRect().top -
                el.closest('[role=region]')!.getBoundingClientRect().top,
        );
    await expect(stack.locator('.toast-enter')).toHaveCount(0);
    await stack.focus();
    await page.clock.fastForward(6000);
    await expect(stack.locator('.toast')).toHaveCount(2);
    await page.getByRole('button', { name: 'Show error toast' }).focus();
    await stack.evaluate((el) => (el.scrollTop += 38));
    const top = await offset();
    expect(top).toBeLessThan(0);
    await page.clock.fastForward(6000);
    await expect(stack.locator('.toast')).toHaveCount(1);
    expect(await offset()).toBeCloseTo(top, 0);
    await show('error');
    await show('success');
    await expect(stack.locator('.toast')).toHaveCount(3);
    await page.clock.fastForward(6000);
    await expect(stack.locator('.toast')).toHaveCount(2);
    await expect.poll(offset).toBeGreaterThanOrEqual(0);
    await expect.poll(offset).toBeLessThan(12);
});

test('an equal-height replacement reveals the new error without motion', async ({
    page,
}) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 320, height: 220 });
    await page.goto('/#feedback');
    await page.addStyleTag({ content: 'html {font-size:24px}' });
    const stack = page.getByRole('region', { name: 'Notifications' });
    const show = page.getByRole('button', { name: 'Show error toast' });
    const add = () => show.evaluate((el: HTMLButtonElement) => el.click());
    for (let i = 0; i < 3; i++) await add();
    await expect(stack).toHaveAttribute('tabindex', '0');
    const offset = () =>
        stack.evaluate(
            (el) =>
                el
                    .querySelector('.toast-slot:last-child')!
                    .getBoundingClientRect().top -
                el.getBoundingClientRect().top,
        );
    await stack.evaluate((el) => (el.scrollTop += 38));
    expect(await offset()).toBeLessThan(0);
    await add();
    await expect.poll(offset).toBeGreaterThanOrEqual(0);
});
