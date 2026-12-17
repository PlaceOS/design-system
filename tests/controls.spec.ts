import { expect, test } from '@playwright/test';

test('vermilion applies to the active theme and resets to PlaceOS pink', async ({
    page,
}) => {
    await page.goto('/#colours');
    const primary = page.getByLabel('Override primary', { exact: true });
    const preset = page.getByRole('button', { name: 'Use vermilion' });
    await preset.click();
    await expect(primary).toHaveValue('#ce421b');
    await page.getByRole('button', { name: 'Dark mode' }).click();
    await expect(primary).toHaveValue('#c92366');
    await preset.click();
    await expect(primary).toHaveValue('#ce421b');
    await page.getByRole('button', { name: 'Reset dark theme' }).click();
    await expect(primary).toHaveValue('#c92366');
});

test('flat actions ripple on press and respect reduced motion', async ({
    page,
}) => {
    await page.goto('/#buttons');
    const quiet = page.getByRole('button', {
        name: 'View details',
        disabled: false,
    });
    const raised = page.getByRole('button', {
        name: 'Save changes',
        disabled: false,
    });
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 60000));
    await quiet.click({ position: { x: 8, y: 8 } });
    const wave = page.locator('.rippling');
    expect(
        await quiet.evaluate((el) =>
            el
                .getAnimations({ subtree: true })
                .some(
                    (animation) =>
                        animation instanceof CSSAnimation &&
                        animation.animationName === 'ripple' &&
                        Number(animation.effect?.getTiming().duration) > 0,
                ),
        ),
    ).toBe(true);
    await expect(wave).toHaveCount(1);
    await page.clock.runFor(510);
    await expect(wave).toHaveCount(0);
    await quiet.press('Enter');
    await expect(wave).toHaveCount(1);
    await raised.click();
    await expect(raised).not.toHaveClass(/rippling/);
    await page.clock.runFor(510);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await quiet.click();
    await expect(wave).toHaveCount(0);
});

test('refresh keeps rooms in place with a floating progress bar', async ({
    page,
}) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto('/#feedback');
    await page.clock.install();
    const directory = page.locator('.directory');
    const rows = directory.locator('.room');
    await expect(rows.first()).toBeVisible();
    await page.clock.pauseAt(new Date(Date.now() + 60000));
    const height = await directory.evaluate((el) => el.clientHeight);
    const before = await rows.allTextContents();
    await directory
        .getByRole('button', { name: 'Refresh', exact: true })
        .click();
    await page.clock.runFor(32);
    const bar = directory.getByRole('progressbar', {
        name: 'Refreshing rooms',
    });
    await expect(bar).toHaveCSS('pointer-events', 'none');
    await expect(bar).toHaveCSS('outline-style', 'solid');
    await expect(bar).not.toHaveCSS('box-shadow', 'none');
    const gap = await bar.evaluate(
        (el) =>
            el.parentElement!.getBoundingClientRect().bottom -
            el.getBoundingClientRect().bottom,
    );
    expect(gap).toBeGreaterThan(10);
    expect(gap).toBeLessThan(22);
    expect(await rows.allTextContents()).toEqual(before);
    expect(await directory.evaluate((el) => el.clientHeight)).toBe(height);
    await expect(directory.locator('.directory-body')).toHaveAttribute(
        'aria-busy',
        'true',
    );
    await directory.getByRole('button', { name: 'Cancel refresh' }).click();
    await page.clock.runFor(32);
    await expect(bar).toBeHidden();
});

test('the collapsed navigation tooltip fades in and out and reopens on return', async ({
    page,
}) => {
    await page.goto('/#navigation');
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    const rooms = page
        .getByRole('navigation', { name: 'North Tower' })
        .getByRole('link', { name: 'Rooms' });
    await expect(
        page.getByRole('navigation', { name: 'North Tower' }),
    ).toHaveCSS('width', '72px');
    // Hold each transition at its first frame to inspect the hit area and reverse the exit.
    await page.evaluate(() => {
        document.addEventListener('transitionrun', (event) => {
            if (
                event.propertyName !== 'opacity' ||
                !(event.target instanceof HTMLElement) ||
                !event.target.matches('.tooltip-panel')
            )
                return;
            for (const a of event.target.getAnimations()) a.pause();
        });
    });
    await rooms.hover();
    const tip = page.locator('.tooltip-panel');
    const paused = () =>
        tip.evaluate((el) =>
            el.getAnimations().some((a) => a.playState === 'paused'),
        );
    await expect.poll(paused).toBe(true);
    expect(
        await rooms.evaluate((link) => {
            const r = link.getBoundingClientRect();
            return link.contains(
                document.elementFromPoint(r.right - 1, r.top + r.height / 2),
            );
        }),
    ).toBe(true);
    await tip.evaluate((el) => el.getAnimations().forEach((a) => a.finish()));
    await expect(tip).toHaveCSS('opacity', '1');
    await page.keyboard.press('Escape');
    await expect.poll(paused).toBe(true);
    await tip.evaluate((el) => {
        el.dataset.original = 'yes';
        el.getAnimations().forEach((a) => (a.currentTime = 50));
    });
    await rooms.dispatchEvent('mouseenter');
    await expect(tip).not.toHaveClass(/closing/);
    await tip.evaluate((el) => el.getAnimations().forEach((a) => a.finish()));
    await expect(tip).toHaveAttribute('data-original', 'yes');
    await expect(tip).toHaveCSS('opacity', '1');
});

test('tab labels stay centred and square actions keep their width', async ({
    page,
}) => {
    await page.goto('/#navigation');
    const tab = page.getByRole('tab', { name: 'Details' });
    const offset = await tab.evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const text = range.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        return Math.abs(text.y + text.height / 2 - box.y - box.height / 2);
    });
    expect(offset).toBeLessThan(1.5);
    await page.setViewportSize({ width: 320, height: 720 });
    const menu = page.getByRole('button', { name: 'Building menu' });
    await menu.evaluate((el) => (el.parentElement!.style.width = '160px'));
    expect(
        await menu.evaluate((el) => el.clientWidth === el.clientHeight),
    ).toBe(true);
});
