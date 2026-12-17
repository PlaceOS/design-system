import { expect, test } from '@playwright/test';

test('room results shrink to one row and scroll under a fixed header', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 590 });
    await page.goto('/#tables');
    const search = page.getByRole('searchbox', { name: 'Search rooms' });
    const results = page.getByRole('region', { name: 'Room results' });
    await search.fill('Banksia');
    await expect(results.getByRole('rowheader')).toHaveCount(1);
    const height = await results.evaluate((el) => el.clientHeight);
    expect(height).toBeLessThan(150);
    await search.clear();
    await page.getByRole('combobox', { name: 'Rows per page' }).click();
    await page.getByRole('option', { name: '10' }).click();
    await expect(results.getByRole('rowheader')).toHaveCount(10);
    await results.press('PageDown');
    await expect
        .poll(() => results.evaluate((el) => el.scrollTop))
        .toBeGreaterThan(0);
    expect(
        await results.evaluate((el) =>
            Math.abs(
                el.getBoundingClientRect().top -
                    el.querySelector('thead')!.getBoundingClientRect().top,
            ),
        ),
    ).toBeLessThan(1);
    await results.getByRole('button', { name: 'Room', exact: true }).click();
    await expect(results.getByRole('rowheader').first()).toContainText(
        'Yarran',
    );
    await expect(results).toHaveJSProperty('scrollTop', 0);
});

test('keyboard focus stays below the sticky selection toolbar', async ({
    page,
    browserName,
}) => {
    await page.setViewportSize({ width: 1280, height: 620 });
    await page.goto('/#tables');
    await page.getByRole('combobox', { name: 'Rows per page' }).click();
    await page.getByRole('option', { name: '25' }).click();
    await page.getByRole('checkbox', { name: 'Select this page' }).check();
    const table = page.getByRole('table');
    await table.getByRole('button', { name: 'Actions for Yarran' }).focus();
    const controls = table.locator('tbody input, tbody button');
    for (let i = 0; i < 12; i++) {
        await page.keyboard.press(
            browserName === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab',
        );
        await expect(controls.nth(-2 - i)).toBeFocused();
        const gap = await table.evaluate(
            (el) =>
                document.activeElement!.getBoundingClientRect().top -
                el.querySelector('thead')!.getBoundingClientRect().bottom,
        );
        expect(gap).toBeGreaterThanOrEqual(0);
    }
});

test('a phone table closes a hidden row menu and shows the next page below the masthead', async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 580 });
    await page.goto('/#tables');
    const results = page.getByRole('region', { name: 'Room results' });
    await page.getByRole('combobox', { name: /Rows/ }).click();
    await page.getByRole('option', { name: '10' }).click();
    await page.getByRole('button', { name: 'Actions for Banksia' }).click();
    await expect(page.getByRole('menu')).toBeVisible();
    await results.evaluate((el) => (el.scrollTop = el.scrollHeight));
    await expect(page.getByRole('menu')).toBeHidden();
    await expect(results).toBeFocused();
    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(results).toHaveJSProperty('scrollTop', 0);
    await expect
        .poll(() =>
            results.evaluate(
                (el) =>
                    el.getBoundingClientRect().top -
                    document.querySelector('.masthead')!.getBoundingClientRect()
                        .bottom,
            ),
        )
        .toBeGreaterThanOrEqual(-1);
});

test('the picker keeps its count and search above the room choices', async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 840 });
    await page.goto('/#lists');
    const picker = page.getByRole('region', { name: 'Available rooms' });
    const search = picker.getByRole('searchbox');
    const count = picker.getByRole('status');
    await picker.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const position = () =>
        picker.evaluate((el) =>
            Array.from(
                el.querySelectorAll('header input, [role=status]'),
                (control) => control.getBoundingClientRect().top,
            ),
        );
    const top = await position();
    await picker.getByRole('checkbox').last().focus();
    await expect
        .poll(() => picker.locator('.choices').evaluate((el) => el.scrollTop))
        .toBeGreaterThan(0);
    expect(await position()).toEqual(top);
    await search.fill('Boronia');
    await expect(count).toHaveText('1 room');
    await expect(picker.getByRole('checkbox')).toHaveAccessibleName(/Boronia/);
});

test('a long bulk confirmation opens at the title and scrolls to the stacked actions', async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 580 });
    await page.goto('/#tables');
    await page.getByRole('checkbox', { name: 'Select this page' }).check();
    await page.getByRole('button', { name: 'Select all 24 rooms' }).click();
    await page.getByRole('button', { name: 'Bulk actions' }).click();
    await page.getByRole('menuitem', { name: 'Take offline' }).click();
    const dialog = page.getByRole('dialog');
    const heading = dialog.getByRole('heading');
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport({ ratio: 1 });
    const list = dialog.getByRole('list');
    expect(await list.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(
        0,
    );
    await page.keyboard.press('Tab');
    const cancel = dialog.getByRole('button', { name: 'Cancel' });
    await expect(cancel).toBeFocused();
    await expect(cancel).toBeInViewport({ ratio: 1 });
    const [first, last] = await dialog
        .getByRole('button')
        .evaluateAll((buttons) =>
            buttons.map((el) => el.getBoundingClientRect()),
        );
    expect(last.y).toBeGreaterThan(first.y + first.height);
    expect(last.width).toBeCloseTo(first.width, 0);
    await page.keyboard.press('Tab');
    await expect(
        dialog.getByRole('button', { name: 'Take offline' }),
    ).toBeInViewport({ ratio: 1 });
});

test('changelog code and tables scroll independently on a phone', async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto('/#content');
    const notes = page.getByRole('article', {
        name: 'Room directory changelog',
    });
    for (const name of ['Room settings', 'Search example']) {
        const region = notes.getByRole('region', { name });
        await region.press('ArrowRight', { delay: 100 });
        await expect
            .poll(() => region.evaluate((el) => el.scrollLeft))
            .toBeGreaterThan(0);
    }
    expect(await notes.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(
        0,
    );
});
