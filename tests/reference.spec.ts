import { expect, test } from '@playwright/test';
import { ok } from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('cancel restores the last save and leaves the preview switch alone', async ({
    browserName,
    page,
}) => {
    await page.goto('/');
    const name = page.getByLabel('Room name');
    const display = page.getByLabel('Display');
    const save = page.getByRole('button', { name: 'Save changes' });
    const seats = page.getByRole('spinbutton', { name: 'Seats' });
    await seats.fill('0');
    await name.fill('  ');
    await name.press('Enter');
    await expect(seats).toHaveAttribute('aria-invalid', 'true');
    await expect(name).toBeFocused();
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    await seats.fill('8');
    await name.fill('Jacaranda');
    await expect(display).toHaveScreenshot([browserName, 'checked.png']);
    await display.uncheck();
    await save.click();
    await display.check();
    await name.fill('Waratah');
    const preview = page.getByRole('switch', { name: 'Show preview' });
    const summary = page.locator('.editor .summary');
    await expect(summary).toContainText('Waratah');
    await expect(preview).toHaveScreenshot([browserName, 'switch-on.png']);
    await preview.click();
    await expect(summary).toBeHidden();
    await expect(preview).toHaveScreenshot([browserName, 'switch-off.png']);
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(preview).not.toBeChecked();
    await expect(summary).toBeHidden();
    await expect(name).toHaveValue('Jacaranda');
    await expect(display).not.toBeChecked();
});

test('colour overrides are independent for each theme', async ({ page }) => {
    await page.goto('/#colours');
    const primary = page.getByLabel('Override primary', { exact: true });
    const on_primary = page.getByLabel('Override primary-content');
    await primary.fill('#00afd0');
    await expect(on_primary).toHaveValue('#0e132a');
    await expect(page.getByText('7.02:1')).toBeVisible();
    const mode = page.getByRole('button', { name: 'Dark mode' });
    await mode.click();
    await expect(page.getByRole('img', { name: 'PlaceOS' })).toHaveScreenshot(
        'dark-logo.png',
    );
    await page.getByLabel('Override text', { exact: true }).fill('#abbccc');
    await expect(primary).toHaveValue('#c92366');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export tokens' }).click();
    const css = await readFile(await (await download).path(), 'utf8');
    expect(css).toContain('--primary: #c92366');
    expect(css).toMatch(
        /\.placeos-ui:not\(\.theme-dark\)\s*\{\s*--primary: #00afd0;/,
    );
    expect(css).toMatch(
        /\.placeos-ui\.theme-dark\s*\{\s*--text: #abbccc;\s*\}/,
    );
    await mode.click();
    await expect(primary).toHaveValue('#00afd0');
    await page.getByRole('button', { name: 'Reset light theme' }).click();
    await expect(on_primary).toHaveValue('#ffffff');
});

test('leaving a loading example prevents a late response from replacing the next page', async ({
    page,
}) => {
    await page.goto('/');
    await expect(page.getByLabel('Room name')).toBeVisible();
    let release: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(
        '**/*.js',
        async (route) => {
            await held;
            await route.continue();
        },
        { times: 1 },
    );
    const request = page.waitForRequest('**/*.js');
    await page.goto('/#uploads');
    const script = await request;
    try {
        await expect(page.getByText(/Loading File uploads/)).toBeVisible();
        await page.goto('/#mobile');
        await expect(page.locator('app-mobile')).toBeVisible();
    } finally {
        release!();
    }
    // Await the same module and its dependencies before checking the current view.
    await page.evaluate(async (url) => {
        await import(url);
        await new Promise(requestAnimationFrame);
    }, script.url());
    await expect(page.locator('app-mobile')).toBeVisible();
    await expect(page.locator('app-uploads')).toHaveCount(0);
});

test('a failed example warns before reloading and leaves Jobs accessible', async ({
    page,
}) => {
    await page.goto('/#jobs');
    await page.getByRole('button', { name: 'Start export' }).click();
    await expect(page.getByRole('article')).toBeVisible();
    await page.route('**/*.js', (route) => route.abort(), { times: 1 });
    await page.goto('/#uploads');
    await expect(page.getByRole('alert')).toContainText(
        'Reloading clears your exports. Check Jobs first.',
    );
    await page.locator('header .job-link').click();
    await expect(page.getByRole('article')).toBeVisible();
});

test('the icon gallery filters spaced names and shows the selected glyph', async ({
    page,
}) => {
    const full_fonts: string[] = [];
    page.on('request', (request) => {
        const url = request.url();
        if (
            request.resourceType() === 'font' &&
            url.includes('material-symbols-rounded') &&
            !url.includes('subset')
        )
            full_fonts.push(url);
    });
    await page.goto('/#icons');
    const search = page.getByRole('searchbox', { name: 'Find an icon' });
    await search.fill('wifi off');
    const choice = page.getByRole('button', { name: 'wifi_off' });
    await expect(page.locator('.icon-grid button')).toHaveCount(1);
    await choice.click();
    await expect(choice).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('main code.row')).toContainText('wifi_off');
    const preview = page.locator('main code.row i');
    await expect(preview).toHaveText('wifi_off');
    const width = await preview.evaluate(async (glyph) => {
        await document.fonts.ready;
        return (
            glyph.getBoundingClientRect().width /
            parseFloat(getComputedStyle(glyph).fontSize)
        );
    });
    expect(width).toBeCloseTo(1);
    expect(full_fonts).toHaveLength(0);
    await search.fill('not an icon name');
    await expect(page.getByRole('status')).toHaveText('No matching icons.');
    // Hold new results in their initial fade through the next keystroke.
    await page.addStyleTag({
        content: '.icon-grid button { transition-delay: 30s; }',
    });
    await search.fill('wifi');
    await expect(page.locator('.icon-grid button')).toHaveCount(2);
    const fade = await choice.evaluateHandle((el) => el.getAnimations()[0]);
    expect(
        await fade.evaluate(
            (a) => a instanceof CSSTransition && a.transitionProperty,
        ),
    ).toBe('opacity');
    await search.fill('wifi o');
    await expect(page.locator('.icon-grid button')).toHaveCount(1);
    expect(
        await choice.evaluate(
            (el, original) => el.getAnimations()[0] === original,
            fade,
        ),
    ).toBe(true);
});

test('motion presets use their displayed timings and Replay starts a new pass', async ({
    page,
}) => {
    await page.goto('/#elevation');
    // Freeze the track so the check does not depend on frame timing.
    await page.addStyleTag({
        content: '.runner { animation-play-state: paused !important; }',
    });
    const presets = page
        .getByRole('group', { name: 'Motion timing' })
        .getByRole('button');
    const dot = page.locator('app-motion-playground .runner');
    await expect(presets).toHaveCount(8);
    for (const preset of await presets.all()) {
        await preset.click();
        await expect(preset).toHaveAttribute('aria-pressed', 'true');
        const ms = Number((await preset.innerText()).match(/(\d+) ms/)?.[1]);
        await expect(dot).toHaveCSS('animation-duration', ms / 1000 + 's');
        const easing = await page.locator('.sample strong + code').innerText();
        await expect(dot).toHaveCSS('animation-timing-function', easing);
    }
    const chart = page.getByRole('button', { name: 'Chart 300 ms' });
    if ((await chart.getAttribute('aria-pressed')) !== 'true')
        await chart.click();
    await expect(chart).toHaveAttribute('aria-pressed', 'true');
    const replay = page.getByRole('button', { name: 'Replay', exact: true });
    await dot.evaluate((el) =>
        el
            .getAnimations()
            .forEach((animation) => (animation.currentTime = 150)),
    );
    await expect
        .poll(() => dot.evaluate((el) => el.getAnimations()[0]?.currentTime))
        .toBe(150);
    await replay.press('Enter');
    await expect
        .poll(() => dot.evaluate((el) => el.getAnimations()[0]?.currentTime))
        .toBe(0);
    await expect(replay).toBeFocused();
    await expect(page.getByText('var(--chart)', { exact: true })).toBeVisible();
});

test('reduced motion keeps timing guidance and selection without playing animations', async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/#elevation');
    const replay = page.getByRole('button', { name: 'Replay', exact: true });
    await expect(replay).toBeVisible();
    await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBe(320);
    await page.setViewportSize({ width: 320, height: 360 });
    const track = page.locator('app-motion-playground .track');
    for (const name of ['Press 80 ms', 'Chart 300 ms']) {
        const preset = page.getByRole('button', { name });
        await preset.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await preset.click();
        await expect(track).toBeInViewport({ ratio: 1 });
        const box = await track.boundingBox();
        const header = await page.locator('.masthead').boundingBox();
        ok(box && header);
        expect(box.y).toBeGreaterThan(header.y + header.height);
    }
    const curve = page.locator('.curve path:not(.guide)');
    const original = await curve.getAttribute('d');
    ok(original);
    await replay.focus();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(replay).toBeHidden();
    await expect(
        page.getByRole('button', { name: 'Chart 300 ms' }),
    ).toBeFocused();
    await page.getByRole('button', { name: 'Selection 230 ms' }).click();
    await expect(
        page.getByText('var(--spring)', { exact: true }),
    ).toBeVisible();
    await expect(curve).not.toHaveAttribute('d', original);
    await expect(page.locator('app-motion-playground .runner')).toHaveCSS(
        'animation-name',
        'none',
    );
    await page.goto('/#data-visualisation');
    await page.getByRole('button', { name: '14 days' }).click();
    await expect(page.locator('.plot polyline').first()).toHaveCSS(
        'animation-name',
        'none',
    );
    await expect(page.locator('.track div').first()).toHaveCSS(
        'transition-duration',
        '0s',
    );
});

test('mobile button feedback stays in view and the shared menu reports the selected command', async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 650 });
    await page.goto('/#buttons');
    await page
        .getByRole('button', { name: 'Save changes', disabled: false })
        .click();
    await expect(page.getByText('Primary button pressed')).toBeInViewport();
    await page.setViewportSize({ width: 320, height: 570 });
    await page
        .getByRole('button', { name: 'View details', disabled: false })
        .click();
    await expect(page.getByText('Quiet button pressed')).toBeInViewport();
    await page.goto('/#elevation');
    await page.getByRole('button', { name: 'Actions', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Duplicate' }).click();
    await expect(page.getByRole('status')).toHaveText('Duplicate selected');
});

test('touch sizing reaches the dialog and the floor dropdown', async ({
    page,
}) => {
    await page.goto('/#sizing');
    const touch = page.getByRole('main').getByRole('button', { name: 'Touch' });
    await touch.click();
    await expect(touch).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('link', { name: 'PlaceOS playground' }).click();
    await page.getByRole('button', { name: 'Open dialog' }).click();
    const floor = page.getByRole('dialog').getByRole('combobox');
    await floor.press('Enter');
    await expect(page.getByRole('listbox')).toHaveAccessibleName('Floor');
    const selected = page.getByRole('option', { selected: true });
    await expect(selected).toHaveCSS('outline-style', 'solid');
    await expect(selected).toHaveCSS('outline-width', '2px');
    const option = page.getByRole('option', { name: 'Level 2' });
    await expect(option).toHaveCSS('min-height', '48px');
    await floor.press('ArrowUp');
    await expect(option).toHaveCSS('outline-style', 'solid');
    await floor.press('Enter');
    await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Save changes' })
        .click();
    await expect(page.getByRole('combobox')).toHaveText('Level 2');
});

test('hovering the gap from a collapsed link keeps the tooltip open', async ({
    page,
}) => {
    await page.clock.install();
    await page.goto('/#navigation');
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect(
        page.getByRole('button', { name: 'Expand sidebar' }),
    ).toBeVisible();
    const rooms = page
        .getByRole('navigation', { name: 'North Tower' })
        .getByRole('link', { name: 'Rooms' });
    await expect(
        page.getByRole('navigation', { name: 'North Tower' }),
    ).toHaveCSS('width', '72px');
    await rooms.hover();
    const tooltip = page.locator('.tooltip-panel');
    await expect(tooltip).toHaveText('Rooms');
    await expect(tooltip).toHaveCSS('opacity', '1');
    const box = await tooltip.boundingBox();
    ok(box);
    await page.clock.pauseAt(new Date(Date.now() + 60000));
    await page.mouse.move(box.x - 3, box.y + 4);
    await page.clock.runFor(200);
    await expect(tooltip).toBeVisible();
    await page.mouse.move(0, 0);
    await page.clock.runFor(200);
    await expect(tooltip).toBeHidden();
});

test('sidebar and breadcrumbs change pages while tabs stay in the room', async ({
    browserName,
    page,
}) => {
    await page.goto('/#navigation');
    const sidebar = page.getByRole('navigation', { name: 'North Tower' });
    const rooms = sidebar.getByRole('link', { name: 'Rooms' });
    await expect(rooms).toHaveAttribute('aria-current', 'location');
    await sidebar
        .getByRole('button', { name: 'Collapse sidebar' })
        .press('Enter');
    await expect(
        sidebar.getByRole('button', { name: 'Expand sidebar' }),
    ).toBeVisible();
    await sidebar.getByRole('link', { name: 'Overview' }).focus();
    // WebKit on macOS uses Option+Tab to include links.
    await page.keyboard.press(
        browserName === 'webkit' && process.platform === 'darwin'
            ? 'Alt+Tab'
            : 'Tab',
    );
    await expect(rooms).toBeFocused();
    const tooltip = page.locator('.tooltip-panel');
    await expect(tooltip).toHaveText('Rooms');
    await page.keyboard.press('Escape');
    await expect(tooltip).toBeHidden();
    await rooms.click();
    await expect(rooms).toHaveAttribute('aria-current', 'page');
    await page.getByRole('link', { name: /Acacia/ }).click();
    await expect(page.getByRole('heading', { name: 'Acacia' })).toBeFocused();

    await page.getByRole('tab', { name: 'Details' }).press('ArrowRight');
    await expect(
        page.getByRole('tabpanel', { name: 'Equipment' }),
    ).toContainText('Wall display');
    await expect(page).toHaveURL(/#navigation\/acacia$/);
    await page
        .getByRole('navigation', { name: 'Breadcrumb' })
        .getByRole('link', { name: 'Rooms' })
        .click();
    await expect(page.getByRole('heading', { name: 'Rooms' })).toBeFocused();
    await page.goBack();
    await expect(page.getByRole('tabpanel', { name: 'Details' })).toContainText(
        '4 seats',
    );
});

test('mobile navigation closes on Escape and links to the sample booking', async ({
    page,
}) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto('/#navigation');
    const menu = page.getByRole('button', { name: 'Building menu' });
    const bookings = page.getByRole('link', { name: 'Bookings' });
    await menu.click();
    await bookings.press('Escape');
    await expect(menu).toBeFocused();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');

    await page.getByRole('button', { name: 'Book room' }).click();
    await page.getByRole('button', { name: 'Confirm booking' }).click();
    await expect(
        page.getByRole('tabpanel', { name: 'Schedule' }),
    ).toContainText('Booked by you');
    await menu.click();
    await bookings.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('link', { name: /Banksia/ }).click();
    await page.getByRole('button', { name: 'Cancel booking' }).click();
    await expect(
        page
            .getByRole('dialog')
            .getByRole('button', { name: 'Cancel booking' }),
    ).toHaveClass(/danger/);
    await page.goBack();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Banksia/ })).toBeVisible();
});

test('a narrow list lets keyboard users reveal truncated details', async ({
    page,
}) => {
    await page.goto('/#lists');
    const examples = page.getByRole('region', { name: 'List item anatomy' });
    const person = examples.locator('summary');
    const clipped = () =>
        person
            .getByText(/Workplace Services/)
            .evaluate((text) => text.scrollWidth > text.clientWidth);
    await examples.getByRole('button', { name: 'Narrow' }).click();
    await expect.poll(clipped).toBe(true);
    await person.press('Enter');
    await expect.poll(clipped).toBe(false);
    await expect(person).toBeFocused();
    await person.press('Space');
    await expect.poll(clipped).toBe(true);
    await examples.getByRole('button', { name: 'Wide' }).click();
    await expect.poll(clipped).toBe(false);
});

test('room search keeps the shortlist and keyboard moves update the first choice', async ({
    page,
}) => {
    await page.goto('/#lists');
    const search = page.getByRole('searchbox', {
        name: 'Search available rooms',
    });
    const shortlist = page.getByRole('list', { name: 'Shortlist' });
    const details = page.getByRole('region', { name: 'First choice' });
    await search.fill('south tower');
    await expect(page.getByRole('list', { name: 'North Tower' })).toBeHidden();
    await page.getByRole('checkbox', { name: /Eucalypt/ }).check();
    await search.fill('no such room');
    await expect(shortlist.getByRole('listitem')).toHaveCount(4);
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(search).toBeFocused();
    await expect(
        page.getByRole('checkbox', { name: /Eucalypt/ }),
    ).toBeChecked();

    const up = shortlist.getByRole('button', { name: 'Move Casuarina up' });
    await up.press('Enter');
    await expect(up).toBeFocused();
    await expect(up).toBeDisabled();
    await expect(shortlist.getByRole('listitem').first()).toContainText(
        'Casuarina',
    );
    await expect(details).toContainText('Casuarina');
    await page.getByRole('checkbox', { name: /Casuarina/ }).uncheck();
    await expect(details).toContainText('Boronia');
});

test('an empty shortlist offers a way back to the rooms on mobile', async ({
    page,
}) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/#lists');
    await page.getByRole('heading', { name: 'Available rooms' }).waitFor();
    for (const checkbox of await page.getByRole('checkbox').all()) {
        await checkbox.uncheck();
    }
    await expect(
        page.getByRole('region', { name: 'First choice' }),
    ).toBeHidden();
    await page.getByRole('button', { name: 'Show available rooms' }).click();
    await expect(page.getByRole('searchbox')).toBeFocused();
    await page.getByRole('checkbox', { name: /Grevillea/ }).check();
    await expect(
        page.getByRole('region', { name: 'First choice' }),
    ).toContainText('Grevillea');
});

test('room filters combine, reset the page and recover from no matches', async ({
    page,
}) => {
    await page.goto('/#tables');
    const range = page.locator('.pagination output');
    await page.getByRole('button', { name: 'Page 5', exact: true }).click();
    await expect(range).toHaveText('21–24 of 24 rooms');
    await expect(
        page.getByRole('button', { name: 'Next page' }),
    ).toBeDisabled();

    await page.getByRole('combobox', { name: 'Building' }).click();
    await page.getByRole('option', { name: 'North Tower' }).click();
    await expect(range).toHaveText('1–5 of 12 rooms');
    await page.getByRole('combobox', { name: 'Status' }).click();
    await page.getByRole('option', { name: 'In use' }).click();
    await expect(range).toHaveText('1–4 of 4 rooms');
    const search = page.getByRole('searchbox');
    await search.fill(' BAN ');
    await expect(range).toHaveText('1–1 of 1 room');
    await expect(page.getByRole('rowheader')).toContainText('Banksia');
    await search.fill('Boronia');
    await expect(range).toHaveText('0 rooms');
    await page.getByRole('button', { name: 'Clear all filters' }).click();
    await expect(search).toBeFocused();
    await expect(range).toHaveText('1–5 of 24 rooms');
});

test('room sorting uses all rows and persists across page sizes and mobile layouts', async ({
    page,
}) => {
    await page.goto('/#tables');
    const seats = page.getByRole('columnheader', { name: 'Seats' });
    await seats.getByRole('button').press('Enter');
    await seats.getByRole('button').press('Enter');
    await expect(seats).toHaveAttribute('aria-sort', 'descending');
    const first = page.getByRole('rowheader').first();
    await expect(first).toContainText('Wattle');
    await page.getByRole('button', { name: 'Next page' }).click();
    await page.getByRole('combobox', { name: 'Rows per page' }).click();
    await page.getByRole('option', { name: '10' }).click();
    await expect(page.getByRole('rowheader')).toHaveCount(10);
    await expect(first).toContainText('Wattle');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Touch' }).click();
    await page.getByRole('button', { name: /Sort by Seats/ }).click();
    await page.getByRole('menuitem', { name: 'Seats' }).click();
    await expect(first).toContainText('Acacia');
    await expect(first).toContainText('4 seats');
    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page.locator('.pagination output')).toHaveText(
        '11–20 of 24 rooms',
    );
    await expect(page.getByRole('table')).toBeFocused();
});

test('selection spans pages, exports only matches and clears on a filter change', async ({
    browserName,
    page,
}) => {
    await page.goto('/#tables');
    const select_page = page.getByRole('checkbox', {
        name: 'Select this page',
    });
    const selected = page.locator('.selection output');
    await page.getByRole('checkbox', { name: 'Select Acacia' }).check();
    await expect(select_page).toHaveJSProperty('indeterminate', true);
    await expect(select_page).toHaveScreenshot([browserName, 'mixed.png']);
    await select_page.check();
    await expect(selected).toHaveText('5 selected');
    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(select_page).not.toBeChecked();
    await page.getByRole('checkbox', { name: 'Select Cedar' }).check();
    await page.getByRole('button', { name: 'Seats', exact: true }).click();
    await expect(selected).toHaveText('6 selected');
    await page.getByRole('button', { name: 'Bulk actions' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: 'Export CSV' }).click();
    const csv = await readFile(await (await download).path(), 'utf8');
    expect(
        csv
            .split('\r\n')
            .slice(1)
            .map((line) => line.split(',')[0]),
    ).toEqual([
        'Acacia',
        'Cedar',
        'Bottlebrush',
        'Banksia',
        'Boronia',
        'Casuarina',
    ]);
    await page.getByRole('combobox', { name: 'Building' }).click();
    await page.getByRole('option', { name: 'North Tower' }).click();
    await expect(selected).toHaveCount(0);
    await select_page.check();
    await page.getByRole('button', { name: 'Select all 12 rooms' }).click();
    await expect(selected).toHaveText('12 selected');
    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(select_page).toBeChecked();
    await select_page.uncheck();
    await expect(selected).toHaveText('7 selected');
    await page.getByRole('button', { name: 'Clear selection' }).click();
    await expect(selected).toHaveCount(0);
});

test('row actions stay local and bulk confirmation lists only rooms that will change', async ({
    page,
}) => {
    await page.goto('/#tables');
    const menu = page.getByRole('button', { name: 'Actions for Banksia' });
    const dialog = page.getByRole('dialog');
    const acacia = page.getByRole('checkbox', { name: 'Select Acacia' });
    await acacia.check();
    await menu.press('Enter');
    await page.getByRole('menuitem', { name: 'Take offline' }).click();
    await expect(dialog).toHaveAccessibleName('Take Banksia offline?');
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await menu.click();
    await page.getByRole('menuitem', { name: 'Take offline' }).click();
    await dialog.getByRole('button', { name: 'Take offline' }).click();
    await expect(page.getByRole('row', { name: /Banksia/ })).toContainText(
        'Offline',
    );
    await expect(acacia).toBeChecked();
    await expect(page.getByRole('row', { name: /Acacia/ })).toContainText(
        'Available',
    );
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('row', { name: /Banksia/ })).toContainText(
        'In use',
    );
    await page.getByRole('checkbox', { name: 'Select this page' }).check();
    await page.getByRole('button', { name: 'Bulk actions' }).click();
    await page.getByRole('menuitem', { name: 'Take offline' }).click();
    await expect(dialog).toHaveAccessibleName('Take 4 rooms offline?');
    await expect(dialog.getByRole('listitem')).toHaveCount(4);
    await expect(dialog).not.toContainText('Bottlebrush');
    await dialog.getByRole('button', { name: 'Take offline' }).click();
    await expect(page.getByRole('button', { name: 'Undo' })).toBeFocused();
    await expect(page.getByRole('cell', { name: 'Offline' })).toHaveCount(5);
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('cell', { name: 'Offline' })).toHaveCount(1);
});

test('dialog and drawer share saved changes and protect unfinished edits', async ({
    page,
}) => {
    await page.goto('/#overlays');
    const drawer = page.getByRole('button', { name: 'Open drawer' });
    const editor = page.getByRole('dialog', { name: 'Room settings' });
    const name = editor.getByLabel('Room name');
    const discard = page.getByRole('dialog', { name: 'Discard changes?' });
    // Edit on insertion, before Playwright can wait for a later frame.
    const initial = await drawer.evaluate((button) => {
        button.focus();
        button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        return new Promise<string>((resolve) => {
            const observer = new MutationObserver(edit);
            function edit() {
                const field = document.querySelector<HTMLInputElement>(
                    '[role="dialog"] #room-name',
                );
                if (!field) return;
                observer.disconnect();
                const value = field.value;
                field.value = 'Waratah';
                field.dispatchEvent(new Event('input', { bubbles: true }));
                resolve(value);
            }
            observer.observe(document.body, { childList: true, subtree: true });
            edit();
        });
    });
    expect(initial).toBe('Banksia');
    await expect(name).toBeFocused();
    await expect(name).toHaveValue('Waratah');
    await editor.getByRole('combobox').click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await expect(discard).toHaveCount(0);
    await expect(editor).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(
        discard.getByRole('button', { name: 'Keep editing' }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(discard).toHaveCount(0);
    await expect(name).toHaveValue('Waratah');
    await editor.getByRole('button', { name: 'Save changes' }).click();
    await expect(drawer).toBeFocused();
    await expect(page.getByRole('heading', { name: 'Waratah' })).toBeVisible();

    const open = page.getByRole('button', { name: 'Open dialog' });
    await open.press('Enter');
    await expect(name).toHaveValue('Waratah');
    await name.fill('Cedar');
    await page.mouse.click(12, 12);
    await expect(discard).toBeVisible();
    await discard.getByRole('button', { name: 'Discard changes' }).click();
    await expect(open).toBeFocused();
    await open.click();
    await expect(name).toHaveValue('Waratah');
    await name.fill('Cedar');
    await name.fill('Waratah');
    await editor.getByRole('button', { name: 'Close room settings' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('deletion defaults to cancel and restores the saved example on a phone', async ({
    page,
}) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/#overlays');
    await page.getByRole('button', { name: 'Touch' }).click();
    const remove = page.getByRole('button', { name: 'Delete room' });
    const confirmation = page.getByRole('dialog', { name: 'Delete Banksia?' });
    await remove.click();
    await expect(
        confirmation.getByRole('button', { name: 'Cancel' }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(remove).toBeFocused();
    await remove.click();
    await confirmation.getByRole('button', { name: 'Delete room' }).click();
    const restore = page.getByRole('button', { name: 'Restore room' });
    await expect(restore).toBeFocused();
    await expect(remove).toBeDisabled();
    await restore.click();
    await page.getByRole('button', { name: 'Open drawer' }).click();
    const editor = page.getByRole('dialog');
    await expect(editor.getByLabel('Room name')).toHaveValue('Banksia');
    await expect(
        editor.getByRole('button', { name: 'Save changes' }),
    ).toBeInViewport();
    await editor.getByLabel('Whiteboard').check();
    await editor.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await expect(editor).toHaveCount(0);
});

test('exported message styles work without the design system app', async ({
    page,
}) => {
    await page.goto('/#feedback');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export CSS' }).click();
    const css = await readFile(await (await download).path(), 'utf8');

    await page.goto('about:blank');
    await page.setContent(`
        <body class="placeos-ui theme-dark">
            <div class="inline-alert success">
                <span class="alert-icon">✓</span>
                <span class="alert-message">Saved</span>
            </div>
            <div class="toast success">
                <span class="toast-icon">✓</span>
                <span class="toast-message">Saved</span>
            </div>
        </body>
    `);
    await page.addStyleTag({ content: css });
    const alert = page.locator('.inline-alert');
    const toast = page.locator('.toast');
    await expect(alert).toHaveCSS('box-shadow', 'none');
    await expect(toast).toHaveCSS('box-shadow', /0px 2px 0px 0px/);
    const strip = await alert
        .locator('.alert-icon')
        .evaluate((element) => getComputedStyle(element).backgroundColor);
    await expect(toast).toHaveCSS('border-top-color', strip);
});

test('a room request can be cancelled, retried and replaced by another preview', async ({
    page,
}) => {
    await page.clock.install();
    await page.goto('/#feedback');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    await button('Error').click();
    await button('Retry').click();
    await expect(button('Cancel refresh')).toBeFocused();
    await expect(
        page.getByRole('progressbar', { name: 'Refreshing rooms' }),
    ).toBeVisible();
    await button('Cancel refresh').click();
    await expect(button('Retry')).toBeVisible();
    await button('Retry').click();
    await page.clock.fastForward(2100);
    await expect(button('Ready')).toHaveAttribute('aria-pressed', 'true');
    await expect(
        page
            .getByRole('region', { name: 'Notifications' })
            .getByText('Room directory refreshed.'),
    ).toBeVisible();
    await button('Dismiss').click();
    await expect(button('Refresh')).toBeFocused();

    await button('Empty').click();
    await button('Load sample rooms').click();
    await button('Loading').click();
    await page.clock.fastForward(2500);
    await expect(
        page.getByRole('progressbar', { name: 'Loading rooms' }),
    ).toBeVisible();
    await expect(page.locator('.toast')).toHaveCount(0);
});

test('a paused room sync holds its progress and stops when leaving feedback', async ({
    page,
}) => {
    await page.clock.install();
    await page.goto('/#feedback');
    const progress = page.getByRole('progressbar', { name: 'Room sync' });
    await page.getByRole('button', { name: 'Start sync' }).click();
    await page.clock.runFor(1300);
    await page.getByRole('button', { name: 'Pause' }).click();
    const paused = await progress.getAttribute('aria-valuenow');
    ok(paused, 'The progress bar needs a value');
    expect(Number(paused)).toBeGreaterThan(0);
    await page.clock.fastForward(7000);
    await expect(progress).toHaveAttribute('aria-valuenow', paused);
    await page.getByRole('button', { name: 'Resume' }).click();
    await page.clock.runFor(6200);
    await expect(progress).toHaveAttribute('aria-valuenow', '100');
    await expect(
        page
            .getByRole('region', { name: 'Notifications' })
            .getByText('All 24 rooms synced.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Sync again' }).click();
    await page.getByRole('link', { name: 'Tables' }).click();
    await expect(page.getByRole('table')).toBeVisible();
    await page.clock.runFor(6400);
    await page.getByRole('link', { name: 'Feedback' }).click();
    await expect(progress).toHaveAttribute('aria-valuenow', '0');
    await expect(page.locator('.toast')).toHaveCount(0);
});

test('focus pauses toast expiry and errors need dismissal', async ({
    page,
}) => {
    await page.clock.install();
    await page.goto('/#feedback');
    const success = page.getByRole('button', { name: 'Show success toast' });
    await success.click();
    const stack = page.getByRole('region', { name: 'Notifications' });
    await stack.getByRole('button', { name: 'Dismiss' }).focus();
    await page.clock.fastForward(6000);
    await expect(
        stack.getByText('Changes to Banksia were saved.'),
    ).toBeVisible();
    const error = page.getByRole('button', { name: 'Show error toast' });
    await error.click();
    await page.clock.fastForward(6000);
    await expect(stack.locator('.toast')).toHaveCount(1);
    await expect(stack.getByText(/Could not save the room/)).toBeVisible();
    await stack.getByRole('button', { name: 'Dismiss' }).click();
    await expect(error).toBeFocused();
});

test('global search restores focus, filters commands and opens a room', async ({
    page,
}) => {
    await page.goto('/#navigation');
    const trigger = page.getByRole('button', { name: 'Open global search' });
    const dialog = page.getByRole('dialog', { name: 'Command palette' });
    const search = dialog.getByRole('combobox');
    await trigger.click();
    await expect(search).toBeFocused();
    await search.fill('no such room');
    await expect(dialog.getByText('No matches')).toBeVisible();
    await search.press('Escape');
    await expect(trigger).toBeFocused();

    await page.keyboard.press('Meta+k');
    await search.fill('>');
    await expect(dialog.getByRole('option')).toHaveCount(3);
    await search.press('ArrowDown');
    await search.press('Enter');
    await expect(page.locator('body')).toHaveAttribute(
        'data-density',
        'compact',
    );
    await expect(dialog).toHaveCount(0);

    await page.keyboard.press('Control+k');
    await search.fill('gum south');
    await search.press('Enter');
    await expect(page.getByRole('searchbox')).toHaveValue('Red Gum');
    await expect(page.getByRole('row', { name: /Red Gum/ })).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await trigger.click();
    await dialog.getByRole('option', { name: /Red Gum/ }).click();
    await expect(page.getByRole('searchbox')).toHaveValue('Red Gum');
    await page.getByRole('link', { name: 'Search and discovery' }).click();
    const recent = page.getByRole('region', { name: 'Recent items' });
    await expect(recent.getByRole('button', { name: 'Red Gum' })).toHaveCount(
        1,
    );
    await recent.getByRole('button', { name: 'Clear all' }).click();
    await expect(recent.getByText('No recent items')).toBeVisible();
});

test('autocomplete selects a room locally and navigation is explicit', async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 820 });
    await page.goto('/#search');
    const field = page.getByRole('combobox', { name: 'Meeting room' });
    await field.fill('unavailable room');
    await expect(page.getByText('No rooms found')).toBeVisible();
    await expect(
        page.getByRole('status').filter({ hasText: 'No matching rooms' }),
    ).toBeAttached();
    await field.fill('level 3');
    await field.press('ArrowDown');
    await field.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
    await expect(field).toHaveValue('level 3');
    await field.press('Enter');
    await expect(field).toHaveValue('Banksia');
    await expect(field).toHaveAttribute('aria-expanded', 'false');
    await expect(page).toHaveURL(/#search$/);
    await page.getByRole('button', { name: 'View in table' }).click();
    await expect(page.getByRole('searchbox')).toHaveValue('Banksia');
    await page.goBack();
    await expect(
        page.getByRole('region', { name: 'Recent items' }),
    ).toContainText('Banksia');
});

test.describe('Date and time', () => {
    test.use({ timezoneId: 'Australia/Sydney' });

    test('a range crosses a year boundary and either end can be edited', async ({
        page,
    }) => {
        await page.clock.setFixedTime(new Date('2026-12-29T04:00:00Z'));
        await page.goto('/#date-time');
        const button = (name: string | RegExp) =>
            page.getByRole('button', { name });
        const apply = button('Apply dates');
        await expect(button(/28 December 2026/)).toBeDisabled();
        await button(/31 December 2026/).click();
        await expect(apply).toBeDisabled();
        await page.keyboard.press('ArrowRight');
        await expect(button(/\b1 January 2027$/)).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('status')).toContainText('1 day 8 hr');
        await button(/End date/).click();
        await expect(button(/30 December 2026/)).toBeDisabled();
        await button(/\b3 January 2027$/).click();
        await button(/Start date/).click();
        await expect(button(/\b4 January 2027$/)).toBeDisabled();
        await button(/\b1 January 2027$/).click();
        await expect(page.getByRole('status')).toContainText('2 days 8 hr');
        await button('Next month').click();
        await expect(
            page.getByRole('heading', { name: 'February 2027' }),
        ).toBeVisible();
        await button('Today').click();
        await expect(button(/29 December 2026/)).toBeFocused();
        await apply.click();
        await expect(page.getByText(/Sample booking updated/)).toContainText(
            /1 Jan 2027.*3 Jan 2027/,
        );
    });

    test('single-day bookings reject skipped times and use elapsed duration', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.clock.setFixedTime(new Date('2027-10-02T03:00:00Z'));
        await page.goto('/#date-time');
        await page.getByRole('button', { name: 'Single date' }).click();
        const start = page.getByLabel('Start time');
        const end = page.getByLabel('End time');
        const apply = page.getByRole('button', { name: 'Apply dates' });
        await start.fill('02:30');
        await start.blur();
        await expect(start).toHaveAttribute('aria-invalid', 'true');
        await expect(apply).toBeDisabled();
        await start.fill('01:30');
        await end.fill('01:00');
        await end.blur();
        await expect(end).toHaveAttribute('aria-invalid', 'true');
        await expect(apply).toBeDisabled();
        await end.fill('03:30');
        await expect(page.getByRole('status')).toContainText('1 hr');
        await expect(apply).toBeEnabled();
        await page.getByRole('button', { name: 'Reset' }).click();
        await expect(start).toHaveValue('09:00');
        await expect(end).toHaveValue('17:00');
    });
});

test('a recurring booking needs a free time on every date and can be undone', async ({
    page,
}) => {
    await page.goto('/#scheduling');
    const button = (name: string | RegExp) =>
        page.getByRole('button', { name });
    await expect(button('Book room')).toBeEnabled();
    await page.getByRole('combobox', { name: 'Repeats' }).click();
    await page.getByRole('option', { name: 'Weekly' }).click();
    await expect(page.getByRole('alert')).toContainText(
        '1 of 4 dates unavailable',
    );
    const dates = page.getByRole('list', { name: 'Booking dates' });
    await expect(dates.getByRole('listitem').nth(1)).toContainText(
        'Unavailable',
    );
    const book = button('Book 4 dates');
    await expect(book).toBeDisabled();
    await button(/Use 11:00/).click();
    await expect(book).toBeFocused();
    await book.click();
    await expect(page.getByRole('status')).toContainText(
        'Banksia booked for 4 dates',
    );
    await expect(button('Undo')).toBeFocused();
    for (let i = 0; i < 7; i++) await button('Next day').press('Enter');
    await expect(button(/Banksia, 11:00 am, Yours/)).toBeVisible();
    await button('Undo').click();
    await expect(button(/Banksia, 11:00 am, Available/)).toBeVisible();
    await expect(book).toBeEnabled();
});

test('the schedule checks the full duration and keeps keyboard selection within opening hours', async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#scheduling');
    const row = page.getByRole('group', { name: 'Banksia timeline' });
    const slot = (time: string) =>
        row.getByRole('button', { name: 'Banksia, ' + time });
    await slot('11:30 am').click();
    await expect(page.getByRole('alert')).toContainText('12:00 pm to 1:30 pm');
    const book = page.getByRole('button', { name: 'Book room' });
    await expect(book).toBeDisabled();
    await page.keyboard.press('ArrowLeft');
    await expect(slot('11:00 am')).toBeFocused();
    await expect(book).toBeEnabled();
    await page.keyboard.press('End');
    await expect(slot('4:00 pm')).toBeFocused();
    await expect(slot('4:00 pm')).toBeInViewport();
    await expect(slot('4:30 pm')).toBeDisabled();
    await page.getByRole('combobox', { name: 'Duration' }).click();
    await expect(page.getByRole('option', { name: '2 hours' })).toBeDisabled();
    await page.getByRole('option', { name: '30 min', exact: true }).click();
    await slot('4:30 pm').click();
    await book.click();
    await expect(page.getByRole('status')).toContainText('4:30 pm to 5:00 pm');
});

test('reporting periods update cards, room capacity and daily table totals together', async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#data-visualisation');
    const totals = page
        .getByRole('region', { name: 'Room totals' })
        .getByRole('article');
    const rooms = page.getByRole('region', { name: 'Utilisation by room' });
    await expect(totals).toContainText([
        /Bookings\s*73/,
        /Booked hours\s*112/,
        /Occupied hours\s*84/,
    ]);
    await expect(rooms).toContainText('40 of 56 h');
    await page.locator('summary', { hasText: 'Daily data' }).click();
    const table = page.getByRole('table');
    await expect(table.getByRole('row')).toHaveCount(9);
    await page.addStyleTag({
        content: '.plot polyline { animation-play-state: paused !important; }',
    });
    const line = page.locator('.plot polyline').first();
    await line.evaluate((el) => el.getAnimations().forEach((a) => a.finish()));
    await page.getByRole('button', { name: '14 days', exact: true }).click();
    await expect(rooms).toContainText('75 of 112 h');
    await expect(line).toHaveCSS('clip-path', /^inset\(0(?:px|%) 100%/);
    await expect(table.getByRole('row')).toHaveCount(16);
    const sums = await table
        .locator('tbody tr')
        .evaluateAll((rows) =>
            [1, 2, 3].map((index) =>
                rows.reduce(
                    (sum, row) => sum + Number(row.children[index].textContent),
                    0,
                ),
            ),
        );
    await expect(
        table.getByRole('row', { name: /Total/ }).getByRole('cell'),
    ).toHaveText(sums.map(String));
    await expect(totals.locator('strong')).toHaveText(sums.map(String));
});

test('the chart shows exact values with the keyboard and keeps hidden series in the table', async ({
    page,
}) => {
    await page.goto('/#data-visualisation');
    const days = page
        .getByRole('group', { name: 'Daily values' })
        .getByRole('button');
    const tooltip = page.getByRole('tooltip');
    await days.first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(days.nth(1)).toBeFocused();
    await expect(tooltip).toContainText('22 h');
    await expect(tooltip).toContainText('18 h');
    await page.keyboard.press('End');
    await expect(days.last()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(tooltip).toBeHidden();
    const booked = page.getByRole('button', { name: 'Booked', exact: true });
    const booked_line = page.locator('polyline[data-series="booked"]');
    const occupied_line = page.locator('polyline[data-series="occupied"]');
    await expect(booked_line).toBeVisible();
    const points = await occupied_line.getAttribute('points');
    ok(points);
    await booked.click();
    await expect(booked_line).toBeHidden();
    await expect(occupied_line).toHaveAttribute('points', points);
    await expect(booked).toHaveAttribute('aria-pressed', 'false');
    await expect(
        page.getByRole('button', { name: 'Occupied', exact: true }),
    ).toBeDisabled();
    await days.nth(1).hover();
    await expect(tooltip).toContainText('18 h');
    await expect(tooltip).not.toContainText('Booked');
    await page.locator('summary', { hasText: 'Daily data' }).click();
    await expect(
        page.getByRole('table').getByRole('row').nth(2).getByRole('cell'),
    ).toHaveText(['12', '22', '18']);
    await booked.click();
    await days.nth(1).click();
    await expect(tooltip).toContainText('22 h');
});

test('dashboard edits keep their order and desktop widths across screen sizes', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1360, height: 960 });
    await page.goto('/#dashboards');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const widgets = page
        .getByRole('list', { name: 'Dashboard widgets' })
        .locator(':scope > [role=listitem]');
    const bookings = page.getByRole('listitem', {
        name: 'Bookings',
        exact: true,
    });
    const width = page.getByRole('combobox', {
        name: 'Bookings width',
        exact: true,
    });
    await button('Edit layout').click();
    await button('Move Bookings later').press('Enter');
    await expect(widgets.nth(1)).toHaveAccessibleName('Bookings');
    await expect(button('Move Bookings later')).toBeFocused();
    await width.click();
    await page.getByRole('option', { name: '2 cols' }).click();
    await button('Remove Occupied hours').click();
    await button('Add widget').click();
    await page.getByRole('menuitem', { name: 'Utilisation by room' }).click();
    await expect(widgets.last()).toHaveAccessibleName('Utilisation by room');
    await button('Save layout').click();
    await expect(button('Edit layout')).toBeFocused();
    await expect(bookings).toHaveCSS('grid-column-start', 'span 2');

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(bookings).toHaveCSS('grid-column-start', 'span 1');
    await button('14 days').click();
    await expect(bookings).toContainText('153');
    await button('Edit layout').click();
    await button('Reset').click();
    await expect(widgets.first()).toHaveAccessibleName('Bookings');
    await button('Cancel').click();
    await expect(widgets.nth(1)).toHaveAccessibleName('Bookings');
    await expect(widgets.last()).toHaveAccessibleName('Utilisation by room');
    await page.setViewportSize({ width: 1360, height: 960 });
    await expect(bookings).toHaveCSS('grid-column-start', 'span 2');
    await expect(
        page.getByRole('heading', { name: 'Occupied hours' }),
    ).toHaveCount(0);
});

test('keyboard moves keep the widget controls below the sticky toolbar on short screens', async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 360 });
    await page.goto('/#dashboards');
    await page.getByRole('button', { name: 'Edit layout' }).click();
    for (const [name, direction] of [
        ['Booked hours', 'earlier'],
        ['Daily room hours', 'later'],
    ]) {
        await page
            .getByRole('button', { name: 'Move ' + name + ' ' + direction })
            .press('Enter');
        const tile = page.getByRole('listitem', { name, exact: true });
        await expect(tile).toBeFocused();
        await page.keyboard.press('Tab');
        const tools = tile.getByRole('group', { name: name + ' layout' });
        await expect(tools.locator(':focus')).toHaveCount(1);
        await expect(tile).toHaveCSS('animation-name', 'none');
        await expect(tools).toBeInViewport({ ratio: 1 });
        const bar = await page.locator('.dashboard-actions').boundingBox();
        const box = await tools.boundingBox();
        ok(bar && box);
        expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    }
});

test('dragging a dashboard widget changes only the draft and an empty layout cannot be saved', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1360, height: 960 });
    await page.goto('/#dashboards');
    const button = (name: string | RegExp) =>
        page.getByRole('button', { name, exact: true });
    await button('Edit layout').click();
    const tiles = page
        .getByRole('list', { name: 'Dashboard widgets' })
        .locator(':scope > [role=listitem]');
    await button('Move Bookings later').press('Enter');
    await expect(tiles.first()).toHaveAccessibleName('Booked hours');
    await button('Reset').click();
    await expect(tiles.first()).toHaveAccessibleName('Bookings');
    // Cross the CDK drag threshold before entering the target widget.
    await page.getByTitle('Drag Bookings', { exact: true }).hover();
    const target = await tiles.nth(1).boundingBox();
    ok(target, 'The drop target must be visible');
    await page.mouse.down();
    await page.mouse.move(
        target.x + target.width / 2,
        target.y + target.height / 2,
        { steps: 18 },
    );
    await expect(page.locator('.cdk-drag-placeholder')).toHaveCSS(
        'animation-name',
        'none',
    );
    await page.mouse.up();
    await expect(tiles.first()).toHaveAccessibleName('Booked hours');
    await button('Cancel').click();
    await expect(tiles.first()).toHaveAccessibleName('Bookings');
    await button('Edit layout').click();
    const count = await tiles.count();
    for (let i = 0; i < count; i++)
        await button(/^Remove /)
            .first()
            .click();
    await expect(button('Save layout')).toBeDisabled();
    await expect(button('Add widget')).toBeFocused();
    await button('Add widget').click();
    await page.getByRole('menuitem', { name: 'Daily data' }).click();
    await button('Save layout').click();
    await expect(tiles).toHaveCount(1);
    await expect(page.getByRole('table')).toBeVisible();
});

test('meeting details block an over-capacity room and link each error to its field', async ({
    page,
}) => {
    await page.goto('/#workflows');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const title = page.getByRole('textbox', { name: 'Meeting title' });
    const attendees = page.getByRole('spinbutton', { name: 'Attendees' });
    await title.fill('  ');
    await page.getByRole('combobox', { name: 'Room', exact: true }).click();
    await page.getByRole('option', { name: /Acacia/ }).click();
    await button('Continue').click();
    await expect(title).toBeFocused();
    await expect(attendees).toHaveAccessibleDescription(/1 to 4 for Acacia/);
    await page
        .getByRole('alert')
        .getByRole('button', { name: 'Attendees' })
        .click();
    await expect(attendees).toBeFocused();
    await title.fill('Weekly check-in');
    await attendees.fill('4');
    await expect(page.getByRole('alert')).toBeHidden();
    await attendees.press('Enter');
    await page.getByRole('checkbox', { name: 'Catering' }).check();
    await expect(
        page.getByRole('spinbutton', { name: 'Servings' }),
    ).toHaveValue('4');
    await button('Reset').click();
    await button('Keep editing').click();
    await button('Go back to Details').click();
    await expect(title).toHaveValue('Weekly check-in');
    await button('Reset').click();
    await button('Discard changes').click();
    await expect(title).toHaveValue('Project planning');
    await expect(attendees).toHaveValue('6');
});

test('review edits recheck catering and hidden answers stay out of the submitted request', async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#workflows');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    await button('Continue').click();
    const catering = page.getByRole('checkbox', { name: 'Catering' });
    const servings = page.getByRole('spinbutton', { name: 'Servings' });
    const notes = page.getByLabel('Dietary requirements');
    const services = page.getByRole('region', {
        name: 'Services',
        exact: true,
    });
    await catering.check();
    await notes.fill('Two vegetarian meals');
    await button('Review request').click();
    await expect(services).toContainText(
        'Dietary needs · Two vegetarian meals',
    );
    await button('Edit meeting details').click();
    await page.getByRole('spinbutton', { name: 'Attendees' }).fill('3');
    await button('Review request').click();
    await expect(servings).toBeFocused();
    await expect(servings).toHaveAccessibleDescription(/1 to 3/);
    await servings.fill('3');
    await button('Review request').click();
    await expect(services).toContainText('Tea and coffee for 3');
    await button('Edit services').click();
    await servings.fill('');
    await catering.uncheck();
    await expect(servings).toHaveCount(0);
    await catering.check();
    await expect(notes).toHaveValue('Two vegetarian meals');
    await catering.uncheck();
    await button('Review request').click();
    await expect(page.getByText(/Two vegetarian meals/)).toHaveCount(0);
    await button('Submit request').click();
    await expect(
        page.getByRole('heading', { name: 'Request submitted' }),
    ).toBeFocused();
    await expect(page.getByText(/Two vegetarian meals/)).toHaveCount(0);
    await expect(
        services.getByText('Whiteboard', { exact: true }),
    ).toBeVisible();
    await button('New request').click();
    await expect(
        page.getByRole('spinbutton', { name: 'Attendees' }),
    ).toHaveValue('6');
});

test('a failed attachment can be retried independently of a cancelled upload', async ({
    page,
}) => {
    await page.clock.install();
    await page.goto('/#uploads');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const fail = page.getByRole('switch', { name: 'Fail next upload' });
    await fail.check();
    await page.clock.pauseAt(new Date(Date.now() + 60000));
    await button('Try sample files').click();
    await page.clock.runFor(32);
    await expect(fail).not.toBeChecked();
    await page.clock.runFor(2600);
    await expect(page.getByRole('alert')).toContainText('Meeting agenda.txt');
    const progress = page.getByRole('progressbar', {
        name: 'Uploading North Tower rooms.csv',
    });
    await expect(progress).toBeVisible();
    await button('Cancel upload of North Tower rooms.csv').click();
    await page.clock.runFor(32);
    await expect(progress).toBeHidden();
    await button('Retry upload of Meeting agenda.txt').press('Enter');
    await page.clock.runFor(32);
    await expect(button('Cancel upload of Meeting agenda.txt')).toBeFocused();
    await page.clock.runFor(4300);
    await page.clock.resume();
    await expect(page.getByRole('status')).toContainText('1 attached');
    await expect(
        page.getByRole('link', { name: 'Download Meeting agenda.txt' }),
    ).toBeFocused();
    await button('Retry upload of North Tower rooms.csv').click();
    await page.clock.runFor(4300);
    await expect(page.getByRole('status')).toContainText('2 attached');
    const agenda = button('Preview Meeting agenda.txt');
    await agenda.click();
    await expect(page.getByRole('dialog')).toContainText('Project planning');
    await page.keyboard.press('Escape');
    await expect(agenda).toBeFocused();
    await button('Reset').click();
    await expect(page.getByRole('listitem')).toHaveCount(0);
});

test('a mixed file drop keeps valid files and reports size, type, empty and duplicate errors', async ({
    page,
}) => {
    await page.clock.install();
    await page.goto('/#uploads');
    const transfer = await page.evaluateHandle(() => {
        const files = new DataTransfer();
        const notes = new File(['Meeting notes'], 'notes.txt', {
            type: 'text/plain',
        });
        for (const file of [
            notes,
            new File([], 'blank.csv'),
            new File(['test'], 'notes.zip'),
            new File([new Uint8Array(5242881)], 'large.jpg'),
            notes,
        ]) {
            files.items.add(file);
        }
        return files;
    });
    const zone = page.locator('.drop-zone');
    await zone.dispatchEvent('dragover', { dataTransfer: transfer });
    await expect(zone).toContainText('Release to add files');
    await zone.dispatchEvent('drop', { dataTransfer: transfer });
    await transfer.dispose();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('blank.csv is empty');
    await expect(alert).toContainText('notes.zip is not a supported file type');
    await expect(alert).toContainText('large.jpg exceeds 5 MB');
    await expect(alert).toContainText('notes.txt is already in the list');
    await page.clock.runFor(4300);
    const download = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download notes.txt' }).click();
    expect(await readFile(await (await download).path(), 'utf8')).toBe(
        'Meeting notes',
    );
    await page.getByRole('button', { name: 'Remove notes.txt' }).click();
    await expect(alert).toContainText('notes.zip is not a supported file type');
    await expect(alert).not.toContainText('already in the list');
    const choose = page.getByRole('button', { name: 'Choose files' });
    await expect(choose).toBeFocused();
    const picker = page.waitForEvent('filechooser');
    await choose.click();
    await (
        await picker
    ).setFiles({
        name: 'notes.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('Meeting notes'),
    });
    await expect(
        page.getByRole('progressbar', { name: 'Uploading notes.txt' }),
    ).toBeVisible();
    await expect(alert).toBeHidden();
});

test('a directory invitation grants its selected role only after acceptance', async ({
    page,
}) => {
    await page.goto('/#people');
    const invite = page.getByRole('button', { name: 'Invite person' });
    await invite.click();
    const dialog = page.getByRole('dialog');
    const person = dialog.getByRole('combobox', { name: /Name or email/ });
    const role = dialog.getByRole('combobox', { name: 'North Tower role' });
    const create = dialog.getByRole('button', { name: 'Create invitation' });
    await expect(role).toHaveText('Viewer');
    await person.fill('SAM.DAVIS@example.com');
    await create.click();
    await expect(person).toBeFocused();
    await expect(dialog.getByRole('alert')).toContainText('already has access');
    await expect(page.getByRole('listbox')).toBeHidden();
    await person.fill('Jordan.Lee@example.com');
    await create.click();
    await expect(dialog.getByRole('alert')).toContainText('already pending');
    await expect(person).toBeFocused();
    await person.fill('Priya');
    await expect(page.getByRole('option', { name: /Priya Rao/ })).toBeVisible();
    await person.dispatchEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        keyCode: 27,
        isComposing: true,
    });
    await expect(person).toHaveValue('Priya');
    await person.press('ArrowDown');
    await person.press('Enter');
    await expect(person).toHaveValue('priya.rao@example.com');
    await role.click();
    await page.getByRole('option', { name: 'Operator' }).click();
    await expect(dialog).toContainText('operate room equipment');
    await create.click();
    await expect(invite).toBeFocused();
    const row = page.getByRole('row', { name: /Priya Rao/ });
    await expect(row).toContainText('Operator');
    await expect(row).toContainText('Pending');
    await page.getByRole('button', { name: 'Active', exact: true }).click();
    await expect(row).toBeHidden();
    await page.getByRole('button', { name: 'Pending', exact: true }).click();
    await row.getByRole('button').click();
    await page.getByRole('menuitem', { name: 'Simulate acceptance' }).click();
    await expect(row).toContainText('Active');
    await expect(row).toContainText('Direct');
    await expect(
        page.getByRole('status').filter({ hasText: '5 active' }),
    ).toContainText('1 pending');
});

test('direct access can be changed and removed while self and group access stay locked', async ({
    page,
}) => {
    await page.goto('/#people');
    const row = (name: string) =>
        page.getByRole('row').filter({ hasText: name });
    for (const name of ['Sam Davis', 'Avery Chen']) {
        await expect(row(name).getByRole('button')).toHaveCount(0);
        await expect(row(name)).toContainText(name);
    }
    const charlie = row('Charlie Shah');
    const actions = charlie.getByRole('button');
    await actions.click();
    await page.getByRole('menuitem', { name: 'Change role' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox').click();
    await page.getByRole('option', { name: 'Manager' }).click();
    await dialog.getByRole('button', { name: 'Save role' }).click();
    await expect(charlie).toContainText('Manager');
    await expect(actions).toBeFocused();
    const search = page.getByRole('searchbox', { name: 'Search people' });
    await search.fill('charlie.shah');
    const remove = page.getByRole('menuitem', { name: 'Remove access' });
    await actions.click();
    await remove.click();
    await expect(dialog).toContainText('Charlie Shah will lose Manager access');
    await page.keyboard.press('Escape');
    await expect(actions).toBeFocused();
    await actions.click();
    await remove.click();
    await dialog.getByRole('button', { name: 'Remove access' }).click();
    await expect(search).toBeFocused();
    await expect(charlie).toBeHidden();
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(row('Sam Davis')).toContainText('Facilities group');
    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(charlie).toContainText('Operator');
});

test('activity filters combine by local date, actor, type and changed value', async ({
    page,
}) => {
    await page.clock.setFixedTime(
        await page.evaluate(() => new Date(2026, 11, 15, 12).getTime()),
    );
    await page.goto('/#activity');
    const choose = async (label: string, name: string) => {
        await page.getByRole('combobox', { name: label }).click();
        await page.getByRole('option', { name, exact: true }).click();
    };
    const status = page.getByRole('status', { name: 'Activity results' });
    await choose('Actor', 'Avery Chen');
    await expect(status).toContainText('3 events');
    await choose('Event type', 'Access');
    await expect(status).toContainText('2 events');
    await choose('Event date', 'Yesterday');
    await expect(status).toContainText('1 event');
    const search = page.getByRole('searchbox', { name: 'Search activity' });
    await search.fill('viewer');
    const change = page.getByRole('button', {
        name: /Avery Chen changed the role of Charlie Shah/,
    });
    await change.press('Enter');
    await expect(change).toHaveAttribute('aria-expanded', 'true');
    const row = page.getByRole('row', { name: /North Tower role/ });
    await expect(row.getByRole('cell')).toHaveText(['Viewer', 'Operator']);
    await search.fill('Capacity');
    await expect(
        page.getByRole('heading', { name: 'No matching events' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Export CSV' }),
    ).toBeDisabled();
    await page.getByRole('button', { name: 'Show all events' }).click();
    await expect(search).toBeFocused();
    await expect(status).toContainText('7 events');
    await expect(row).toBeVisible();
    await expect(
        page.getByRole('table', { name: 'Changes to Banksia' }),
    ).toBeVisible();
    await change.press('Space');
    await expect(row).toBeHidden();
});

test('audit export includes one row per changed field for matching events only', async ({
    page,
}) => {
    await page.goto('/#activity');
    await page.getByRole('combobox', { name: 'Event type' }).click();
    await page.getByRole('option', { name: 'Rooms', exact: true }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export CSV' }).click();
    const csv = await readFile(await (await download).path(), 'utf8');
    const lines = csv.split('\r\n');
    expect(lines).toHaveLength(4);
    const [header, capacity, video, status] = lines;
    expect(header).toContain('Time (UTC)');
    const iso = await page
        .getByRole('button', { name: /updated Banksia/ })
        .locator('time')
        .getAttribute('datetime');
    expect(capacity).toContain(
        '"EVT-1048","' + iso + '","Avery Chen","Backoffice"',
    );
    expect(capacity).toContain('"Capacity","6 seats","8 seats"');
    expect(video).toContain('"Video conferencing","Off","On"');
    expect(status).toContain('"Room monitor","Automation"');
    expect(status).toContain('"Room status","Available","Offline"');
});

test('muted topics stay in the inbox while the bell tracks unread alerts', async ({
    page,
}) => {
    await page.goto('/#notifications');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const count = page.getByRole('status', { name: 'Inbox count' });
    const bell = page.getByRole('button', { name: /Notification centre,/ });
    const centre = page.getByRole('dialog', { name: 'Notification centre' });
    const offline = /Paperbark is offline/;
    await button('Preferences').click();
    await page.getByRole('switch', { name: 'Room alerts' }).uncheck();
    await button('Done').click();
    await expect(count).toContainText('3 unread');
    await expect(bell).toHaveAccessibleName('Notification centre, 2 unread');
    await bell.click();
    await expect(centre.getByRole('button', { name: offline })).toHaveCount(0);
    await centre.getByRole('button', { name: /Design review moved/ }).click();
    await expect(
        page.getByRole('heading', { name: 'Design review moved' }),
    ).toBeFocused();
    await expect(count).toContainText('2 unread');
    await expect(bell).toHaveAccessibleName('Notification centre, 1 unread');
    await button('Mark as unread').click();
    await button('Unread').click();
    await page.getByRole('button', { name: offline }).click();
    await expect(page.getByRole('button', { name: offline })).toBeHidden();
    await button('Acknowledge alert').click();
    await expect(page.getByText('Alert acknowledged')).toBeVisible();
    await button('Mark all read').click();
    await expect(page.getByText('All caught up')).toBeVisible();
    await bell.click();
    await expect(centre.getByText('No new alerts')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(bell).toBeFocused();
    await button('Show all messages').click();
    await page.getByRole('button', { name: offline }).click();
    await expect(page.getByText('Alert acknowledged')).toBeVisible();
});

test('mobile inbox preserves replies and separates read state from a meeting response', async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#notifications');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const invitation = page.getByRole('button', { name: /Project planning/ });
    await invitation.click();
    await button('Mark as unread').click();
    await button('Inbox').click();
    await expect(invitation).toHaveAccessibleName(/Unread/);
    await page
        .getByRole('button', { name: 'Notification centre, 4 unread' })
        .click();
    await page
        .getByRole('dialog')
        .getByRole('button', { name: /Project planning/ })
        .press('Enter');
    await expect(
        page.getByRole('heading', { name: 'Project planning' }),
    ).toBeFocused();
    await button('Accept').click();
    await expect(
        page.getByRole('status').filter({ hasText: 'Accepted' }),
    ).toBeFocused();
    await button('Inbox').click();
    await expect(invitation).not.toHaveAccessibleName(/Unread/);
    await invitation.click();
    await button('Decline instead').click();
    await expect(
        page.getByRole('status').filter({ hasText: 'Declined' }),
    ).toBeVisible();
    await button('Reset').click();
    await invitation.click();
    await expect(button('Accept')).toBeVisible();
});

test('room settings drafts span sections while personal switches take effect immediately', async ({
    page,
}) => {
    await page.goto('/#settings');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const bookings = page.getByRole('tab', { name: 'Bookings' });
    const preview = page.getByRole('complementary', {
        name: 'Booking preview',
    });
    const status = page.getByRole('status').filter({ hasText: 'unsaved' });
    await button('Advanced overrides').click();
    await page.getByRole('combobox', { name: 'Turnaround time' }).click();
    await page.getByRole('option', { name: '15 minutes' }).click();
    await expect(preview).toContainText('11:15');
    await bookings.press('ArrowRight');
    await page.getByRole('combobox', { name: 'Meeting title' }).click();
    await page.getByRole('option', { name: 'Hide' }).click();
    await expect(preview).toContainText('Busy');
    await expect(status).toContainText('2 unsaved changes');
    await page.getByRole('tab', { name: 'My view' }).click();
    await page.getByRole('switch', { name: 'Use 24-hour time' }).check();
    await page
        .getByRole('switch', { name: 'Show floor and building' })
        .uncheck();
    await expect(preview).toContainText('10:00 – 11:00');
    await expect(preview).not.toContainText('Level 3');
    await expect(status).toContainText('2 unsaved changes');
    await page.getByRole('link', { name: 'Playground', exact: true }).click();
    await page.getByRole('link', { name: 'Settings and preferences' }).click();
    await expect(status).toContainText('2 unsaved changes');
    await expect(preview).toContainText('Busy');
    await button('Discard').click();
    await expect(preview).toContainText('Project planning');
    await expect(preview).not.toContainText('11:15');
    await expect(preview).not.toContainText('Level 3');
    await expect(preview).toContainText('10:00 – 11:00');
    await expect(button('Save changes')).toBeDisabled();
});

test('building defaults are staged, and equal room values remain explicit overrides', async ({
    page,
}) => {
    await page.goto('/#settings');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const duration = page.getByRole('combobox', { name: 'Default duration' });
    const dialog = page.getByRole('dialog');
    await button('Use building defaults').click();
    await page.keyboard.press('Escape');
    await expect(duration).toContainText('60 minutes');
    await button('Use building defaults').click();
    await button('Use defaults').click();
    await expect(duration).toContainText('30 minutes');
    await expect(duration).toHaveAccessibleDescription(/Inherited/);
    await expect(page.getByText('2 unsaved changes')).toBeVisible();
    await expect(page.getByText('Sam Davis')).toBeHidden();
    await button('Save changes').press('Enter');
    await expect(
        page
            .getByRole('status')
            .filter({ hasText: 'Room settings saved locally' }),
    ).toBeFocused();
    await duration.click();
    await page.getByRole('option', { name: '30 minutes' }).click();
    await expect(duration).toHaveAccessibleDescription(/Override/);
    await expect(button('Save changes')).toBeEnabled();
    await duration.click();
    await page.getByRole('option', { name: 'Use building default' }).click();
    await expect(button('Save changes')).toBeDisabled();
    await button('Reset example').click();
    await dialog.getByRole('button', { name: 'Reset example' }).click();
    await expect(duration).toContainText('60 minutes');
    await expect(page.getByText('Sam Davis')).toBeVisible();
});

test('floor plan filters, keyboard selection and routes stay in sync with the directory', async ({
    page,
}) => {
    await page.goto('/#locations');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const directory = page.getByRole('region', { name: 'Floor directory' });
    const detail = page.getByRole('status', { name: 'Selected space' });
    const search = directory.getByRole('searchbox');
    const desk = button('Desk 3.03, Available');
    await button('Tea Tree, Available').press('ArrowDown');
    await expect(desk).toBeFocused();
    await desk.press('Enter');
    await expect(
        directory.getByRole('button', { name: /Desk 3.03/ }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(detail).toContainText('Desk 3.03');
    await button('Zoom in').click();
    await button('Zoom in').click();
    await expect(button('Fit floor plan')).toHaveText('200%');
    await directory.getByRole('button', { name: /Banksia/ }).click();
    const banksia = button('Banksia, In use');
    await expect(banksia).toBeInViewport({ ratio: 1 });
    await expect(banksia).toHaveAttribute('aria-pressed', 'true');
    await button('Show route').click();
    await expect(button('Fit floor plan')).toHaveText('100%');
    await expect(page.getByText(/first door on the left/)).toBeVisible();
    await page.getByRole('switch', { name: 'Available only' }).check();
    await expect(banksia).toBeHidden();
    await expect(button('Hide route')).toBeHidden();
    await expect(directory.getByRole('button')).toHaveCount(4);
    await button('Desks').click();
    await expect(directory.getByRole('button')).toHaveCount(3);
    await search.fill('D04');
    await expect(detail).toContainText('Desk 3.04');
    await search.fill('D05');
    await expect(detail).toBeHidden();
    await button('Clear filters').click();
    await expect(search).toBeFocused();
    await expect(directory.getByRole('button')).toHaveCount(9);
});

test('mobile directory locates a desk on the map and clears old directions when floors change', async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#locations');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const pick = async (name: string, value: string) => {
        await page.getByRole('combobox', { name }).click();
        await page.getByRole('option', { name: value, exact: true }).click();
    };
    await button('List').click();
    await page
        .getByRole('searchbox', { name: 'Search this floor' })
        .fill('Desk 3.04');
    await page.getByRole('button', { name: /Desk 3.04/ }).click();
    await expect(button('Map')).toHaveAttribute('aria-pressed', 'true');
    await expect(button('Desk 3.04, Available')).toBeFocused();
    await button('Show route').click();
    await expect(page.getByText(/first desk on the right/)).toBeVisible();
    await pick('Building', 'South Tower');
    await expect(button('Show route')).toBeVisible();
    await expect(button('Eucalypt, Available')).toBeVisible();
    await pick('Floor', 'Level 2');
    await expect(button('Eucalypt, Available')).toBeHidden();
    await expect(button('Boronia, Available')).toBeVisible();
    await button('List').click();
    await expect(
        page.getByRole('searchbox', { name: 'Search this floor' }),
    ).toHaveValue('');
    await expect(
        page
            .getByRole('region', { name: 'Floor directory' })
            .getByRole('button'),
    ).toHaveCount(9);
});

test('room scenes update available devices and skip disconnected blinds', async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#room-controls');
    const blinds = page.getByRole('slider', { name: 'Blinds opening' });
    const scene = page.getByRole('button', { name: 'Presentation' });
    const source = page.getByRole('combobox', { name: 'Input source' });
    await page.getByRole('switch', { name: 'Blinds offline' }).check();
    await scene.click();
    await expect(blinds).toBeDisabled();
    await expect(blinds).toHaveValue('75');
    await expect(source).toContainText('HDMI 1');
    await expect(page.getByRole('slider', { name: 'Brightness' })).toHaveValue(
        '30',
    );
    await expect(page.getByRole('slider', { name: 'Volume' })).toHaveValue(
        '50',
    );
    await expect(scene).toHaveAttribute('aria-pressed', 'false');
    await page.getByRole('button', { name: 'Reconnect' }).click();
    await expect(blinds).toBeEnabled();
    await expect(blinds).toBeFocused();
    await scene.click();
    await expect(blinds).toHaveValue('0');
    await expect(scene).toHaveAttribute('aria-pressed', 'true');
    await source.click();
    await page.getByRole('option', { name: 'Room PC' }).click();
    await expect(scene).toHaveAttribute('aria-pressed', 'false');
    await page.getByRole('switch', { name: 'Display power' }).uncheck();
    await expect(source).toBeDisabled();
});

test('a failed command restores the confirmed value and retries only that device', async ({
    page,
}) => {
    await page.clock.install();
    await page.goto('/#room-controls');
    await expect(page.getByRole('slider', { name: 'Volume' })).toBeVisible();
    await page.clock.pauseAt(new Date(Date.now() + 60000));
    const volume = page.getByRole('slider', { name: 'Volume' });
    const pending = page.getByRole('progressbar', { name: 'Updating Audio' });
    const target = page.getByRole('status', { name: 'Target temperature' });
    await volume.press('ArrowRight');
    await page.clock.runFor(32);
    await expect(pending).toBeVisible();
    await page.clock.runFor(900);
    await expect(pending).toBeHidden();
    await page.getByRole('switch', { name: 'Fail next command' }).check();
    await volume.press('ArrowRight');
    await volume.press('ArrowRight');
    await expect(volume).toHaveValue('43');
    await page.getByRole('button', { name: 'Increase temperature' }).click();
    await page.clock.runFor(900);
    await expect(page.getByRole('alert')).toContainText(
        'Audio rejected the command',
    );
    await expect(volume).toHaveValue('41');
    await page.getByRole('button', { name: 'Retry' }).click();
    await page.clock.runFor(32);
    await expect(pending).toBeVisible();
    await expect(volume).toBeFocused();
    await page.clock.runFor(900);
    await expect(pending).toBeHidden();
    await expect(volume).toHaveValue('43');
    await expect(target).toHaveText('22.5°C');
    await expect(page.getByRole('alert')).toBeHidden();
});

test('a failed power change closes the disabled input menu', async ({
    page,
}) => {
    await page.clock.install();
    await page.goto('/#room-controls');
    const power = page.getByRole('switch', { name: 'Display power' });
    const source = page.getByRole('combobox', { name: 'Input source' });
    await expect(power).toBeChecked();
    await page.clock.pauseAt(new Date(Date.now() + 60000));
    await power.uncheck();
    await page.clock.runFor(900);
    await page.getByRole('switch', { name: 'Fail next command' }).check();
    await power.check();
    await page.clock.runFor(32);
    await source.click();
    await page.clock.runFor(32);
    await expect(page.getByRole('option', { name: 'Room PC' })).toBeVisible();
    await page.clock.runFor(900);
    await expect(source).toBeDisabled();
    await expect(source).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('option', { name: 'Room PC' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Retry' }).press('Enter');
    await page.clock.runFor(32);
    await expect(power).toBeFocused();
    await page.clock.runFor(900);
    await expect(source).toHaveText('Wireless');
});

test('a walk-up booking updates signage and stops before the next reservation', async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#kiosks');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const room = page.getByRole('group', { name: 'Banksia' });
    await page.getByRole('radio', { name: '15 min' }).check();
    await button('Book until 10:30 am').click();
    await button('Extend 15 min').click();
    await button('Signage').click();
    await expect(room).toContainText('In use');
    await expect(room).toContainText('Until 10:45 am');
    await button('Room panel').click();
    await button('Extend 15 min').click();
    await expect(button('Extend 15 min')).toBeDisabled();
    await expect(page.getByRole('status')).toContainText(
        'Booked until 11:00 am',
    );
    await button('End early').click();
    await expect(button('Keep booking')).toBeFocused();
    await button('Keep booking').click();
    await button('End early').click();
    await button('End now').click();
    await button('Signage').click();
    await expect(room).toContainText('Available');
});

test('kiosk controls keep the selected device state across screens', async ({
    page,
}) => {
    await page.goto('/#kiosks');
    const controls = page.getByRole('button', {
        name: 'Controls',
        exact: true,
    });
    await controls.click();
    const power = page.getByRole('switch', { name: 'Display power' });
    await expect(power).toBeChecked();
    await power.uncheck();
    await page.getByRole('button', { name: 'Room panel', exact: true }).click();
    await expect(power).toBeHidden();
    await controls.click();
    await expect(power).not.toBeChecked();
});

test('visitor kiosk clears a visit on timeout, completion and screen changes', async ({
    page,
}) => {
    await page.clock.install();
    await page.goto('/#kiosks');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const code = page.getByLabel('Enter your visitor code');
    await button('Visitor kiosk').click();
    await code.fill('1111');
    await code.press('Enter');
    await expect(page.getByRole('alert')).toContainText('Code not recognised');
    await expect(code).toHaveValue('');
    for (const key of '2468') await button(key).click();
    await button('Continue').click();
    await expect(page.getByText(/Meeting with Sam/)).toBeVisible();
    await page.clock.fastForward(40100);
    await expect(button('Continue visit')).toHaveAccessibleDescription(
        /20 seconds/,
    );
    await expect(page.getByText(/Meeting with Sam/)).toBeHidden();
    await button('Continue visit').click();
    await expect(button('Check in')).toBeVisible();
    const trigger = page.getByRole('button', { name: /Open global search/i });
    const search = page.getByRole('dialog').getByRole('combobox');
    await page.keyboard.press('Control+k');
    await expect(search).toBeFocused();
    await page.clock.fastForward(40100);
    await expect(page.locator('#visitor-timeout')).toBeVisible();
    await expect(
        page.locator('[aria-live="assertive"]:not([aria-hidden="true"] *)'),
    ).toContainText('20 seconds');
    await expect(search).toBeFocused();
    await page.clock.fastForward(20100);
    await expect(code).toHaveValue('');
    await expect(search).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await code.fill('2468');
    await button('Continue').click();
    await button('Check in').click();
    await expect(button('Finish')).toBeVisible();
    await trigger.click();
    await expect(search).toBeFocused();
    await page.clock.fastForward(8100);
    await expect(code).toBeAttached();
    await expect(search).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(code).toHaveValue('');
    await code.fill('24');
    await button('Room panel').click();
    await button('Visitor kiosk').click();
    await expect(code).toHaveValue('');
});

test('Escape restores Search when the kiosk warning removes the opener in the same frame', async ({
    page,
}) => {
    await page.clock.install();
    await page.goto('/#kiosks');
    await page.getByRole('button', { name: 'Visitor kiosk' }).click();
    await page.clock.pauseAt(new Date(Date.now() + 60000));
    const code = page.getByLabel('Enter your visitor code');
    await code.fill('24');
    await expect(code).toBeFocused();

    // Queue Escape after the warning timer, before Angular renders the warning.
    await page.evaluate(() => {
        setTimeout(() => {
            document.activeElement?.dispatchEvent(
                new KeyboardEvent('keydown', {
                    key: 'Escape',
                    keyCode: 27,
                    bubbles: true,
                    cancelable: true,
                }),
            );
        }, 40000);
    });
    await page.keyboard.press('Control+k');
    await page.clock.runFor(64);
    const search = page.getByRole('dialog').getByRole('combobox');
    await expect(search).toBeFocused();
    await page.clock.fastForward(40000);
    await page.clock.runFor(64);
    await expect(page.locator('#visitor-timeout')).toBeVisible();
    await expect(search).toHaveCount(0);
    await expect(
        page.getByRole('button', { name: /Open global search/i }),
    ).toBeFocused();
});

test('lobby signage can pause, advance and resume with reduced motion', async ({
    page,
}) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.install();
    await page.goto('/#kiosks');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const level = (number: number) =>
        page.getByRole('heading', { name: 'Level ' + number });
    await button('Signage').click();
    await expect(button('Resume')).toBeVisible();
    await page.clock.fastForward(12100);
    await expect(level(3)).toBeVisible();
    await button('Next floor').click();
    await expect(level(4)).toBeVisible();
    await button('Resume').click();
    await expect(button('Pause')).toBeVisible();
    await page.clock.fastForward(12100);
    await expect(level(1)).toBeVisible();
    await button('Pause').click();
    await expect(button('Resume')).toBeVisible();
    await page.clock.fastForward(12100);
    await expect(level(1)).toBeVisible();
});

test('mobile booking keeps saved rooms, blocks conflicts and restores sheet focus', async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#mobile');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const book = button('Book a room');
    const sheet = page.getByRole('dialog');
    await button('Spaces').click();
    await button('Save Acacia').click();
    await button('Saved').click();
    const room = page.getByRole('button', { name: /Book Acacia,/ });
    await room.click();
    await expect(sheet.getByRole('radio', { name: /Acacia/ })).toBeChecked();
    await expect(sheet.getByRole('radio', { name: '10:00 am' })).toBeDisabled();
    await expect(button('Close sheet')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(button('Book Acacia at 11:00 am')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(room).toBeFocused();
    await button('Left').click();
    await expect(book).toHaveCSS('justify-self', 'start');
    await button('Right').click();
    await expect(book).toHaveCSS('justify-self', 'end');
    await book.click();
    await sheet.getByRole('radio', { name: '1:00 pm' }).check();
    await button('Book Acacia at 1:00 pm').click();
    await expect(button('Today')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('status')).toContainText(
        'Acacia booked for 1:00 pm',
    );
    await book.click();
    await expect(sheet.getByRole('radio', { name: '1:00 pm' })).toBeDisabled();
    await button('Close sheet').click();
    await expect(book).toBeFocused();
    await button('Saved').click();
    await expect(room).toBeVisible();
});

test('mobile swipe only reveals Cancel and the booking sheet offers a keyboard alternative', async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#mobile');
    const row = page.getByRole('button', { name: /^10:00 am.*Design review/ });
    const cancel = page.getByRole('button', { name: /Cancel Design review/ });
    const sheet = page.getByRole('dialog');
    const drag = async (locator: typeof row, dx: number, dy: number) => {
        const box = await locator.boundingBox();
        if (!box) throw new Error('The drag target is hidden.');
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + dx, y + dy, { steps: 8 });
        await page.mouse.up();
    };
    await expect(row).toBeVisible();
    await expect(cancel).toHaveCount(0);
    await drag(row, -100, 3);
    await expect(cancel).toBeVisible();
    await expect(sheet).toBeHidden();
    await drag(row, 95, 1);
    await expect(cancel).toHaveCount(0);
    await drag(row, -100, 0);
    await cancel.click();
    await sheet.getByRole('button', { name: 'Keep booking' }).click();
    await expect(row).toBeFocused();
    await row.press('Enter');
    await expect(sheet).toHaveAccessibleName('Booking details');
    await drag(sheet.locator('.grip'), 0, 95);
    await expect(sheet).toBeHidden();
    await expect(row).toBeFocused();
    await row.press('Enter');
    await sheet.getByRole('button', { name: 'Cancel booking' }).press('Enter');
    await expect(sheet).toHaveAccessibleName('Cancel booking?');
    await sheet.getByRole('button', { name: 'Cancel booking' }).press('Enter');
    await expect(row).toHaveCount(0);
    await expect(page.getByRole('status')).toContainText(
        'Design review cancelled',
    );
});

test('accessibility walkthrough links errors to the field and keeps focus after save', async ({
    page,
}) => {
    await page.goto('/#accessibility');
    const main = page.getByRole('main', {
        name: 'Accessibility and inclusive design',
    });
    await expect(main).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(
        page.getByRole('link', { name: 'Skip to main content' }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(main).toBeFocused();
    await expect(page).toHaveURL(/#accessibility$/);

    await page
        .getByRole('button', { name: 'Focus Display name' })
        .press('Enter');
    const name = page.getByRole('textbox', { name: 'Display name' });
    await expect(name).toBeFocused();
    await expect(name).toHaveAccessibleDescription('Shown to other attendees.');
    await name.fill('  ');
    const save = page.getByRole('button', {
        name: 'Save preferences',
        exact: true,
    });
    await name.evaluate((el) => {
        el.addEventListener(
            'focus',
            () => {
                el.dataset.invalidAtFocus =
                    el.getAttribute('aria-invalid') ?? '';
            },
            { once: true },
        );
    });
    await save.click();
    await expect(name).toBeFocused();
    await expect(name).toHaveAttribute('data-invalid-at-focus', 'true');
    await expect(name).toHaveAccessibleDescription('Enter a display name.');

    await name.fill('Morgan');
    await page.keyboard.press('Tab');
    await expect(
        page.getByRole('checkbox', { name: 'Live captions' }),
    ).toBeFocused();
    await page.keyboard.press('Space');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Space');
    await page.keyboard.press('Tab');
    await expect(save).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status')).toHaveText(
        'Preferences saved for Morgan. Live captions off. Step-free directions on.',
    );
    await expect(save).toBeFocused();
});

test('accessibility contrast checks use the current theme overrides', async ({
    page,
}) => {
    await page.goto('/#colours');
    await page.getByLabel('Override muted', { exact: true }).fill('#ffffff');
    await page
        .getByRole('link', { name: 'Accessibility and inclusive design' })
        .click();
    const secondary = page
        .getByRole('listitem')
        .filter({ hasText: 'Secondary text' });
    await expect(secondary).toContainText('1.00:1');
    await expect(secondary).toContainText('Review');
    await page.getByRole('button', { name: 'Dark mode' }).click();
    await expect(secondary).toContainText('Pass');
});

test('accessibility preview respects system motion and fits 200% text on a narrow screen', async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#accessibility');
    const menu = page.getByRole('button', { name: 'Navigation', exact: true });
    await menu.click();
    await expect(
        page.getByRole('link', { name: 'Accessibility and inclusive design' }),
    ).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();

    const motion = page.getByRole('switch', { name: 'Reduce motion' });
    await expect(motion).toBeChecked();
    await expect(motion).toBeDisabled();
    await expect(motion).toHaveCSS('transition-duration', '0s');
    await page.getByRole('button', { name: 'Touch', exact: true }).click();
    await page.getByRole('button', { name: '200%' }).click();
    await expect(page.getByRole('textbox')).toHaveCSS('font-size', '32px');
    const form = page.getByRole('form', { name: 'Meeting preferences' });
    expect(
        await form.evaluate(
            (el) =>
                el.scrollWidth <= el.clientWidth &&
                document.documentElement.scrollWidth <= innerWidth,
        ),
    ).toBe(true);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(motion).toBeEnabled();
    await expect(motion).not.toBeChecked();
});

test('localisation mirrors actions, isolates room codes and applies Arabic plural forms', async ({
    page,
}) => {
    await page.goto('/#localisation');
    const translation = page.getByRole('region', { name: 'Translation' });
    const card = translation.getByRole('article');
    await expect(card).toHaveAttribute('lang', 'ar-EG');
    await expect(card).toHaveCSS('direction', 'rtl');
    await expect(card.getByText('Banksia · NT-03')).toHaveCSS(
        'direction',
        'ltr',
    );
    const action = card.getByRole('button', { name: 'تأكيد الحجز' });
    const left = await action.evaluate((el) => {
        const article = el.closest('article');
        if (!article) throw new Error('Missing booking card');
        const { left, width } = article.getBoundingClientRect();
        return el.getBoundingClientRect().left < left + width / 2;
    });
    expect(left).toBe(true);
    const remove = card.getByRole('button', { name: 'إزالة ضيف' });
    await expect(card).toContainText('٣ ضيوف');
    for (const label of ['ضيفان', 'ضيف واحد', 'لا ضيوف']) {
        await remove.click();
        await expect(card).toContainText(label);
    }
    await expect(remove).toBeDisabled();
    await expect(page.getByRole('region', { name: 'Reference' })).toContainText(
        '0 guests',
    );
    await action.click();
    await expect(card).toContainText('تم تأكيد الحجز');
    await expect(
        page.getByRole('button', { name: 'Add a guest' }),
    ).toBeDisabled();
    await page.getByRole('button', { name: 'Edit booking' }).click();
    await expect(action).toBeVisible();
});

test('localisation separates translation, regional formats and booking time zone', async ({
    page,
}) => {
    await page.goto('/#localisation');
    const card = page
        .getByRole('region', { name: 'Translation' })
        .getByRole('article');
    await page.getByRole('button', { name: /United States/ }).click();
    await expect(card).toContainText('3 ضيوف');
    await expect(card).toContainText('March 18, 2027');
    await page.getByRole('combobox', { name: 'Language' }).click();
    await page.getByRole('option', { name: 'Français' }).click();
    await expect(card).toContainText('3 personnes');
    await expect(card).toContainText('March 18, 2027');
    const time = card.locator('time');
    const start = await time.getAttribute('datetime');
    ok(start, 'The booking needs a start time');
    await page.getByRole('combobox', { name: 'Time zone' }).click();
    await page.getByRole('option', { name: 'Los Angeles' }).click();
    await expect(card).toContainText('March 17, 2027');
    await page.getByRole('combobox', { name: 'Regional format' }).click();
    await page.getByRole('option', { name: 'Match language' }).click();
    await expect(card).toContainText('17 mars 2027');
    await expect(card).toContainText('1 234,50 AUD');
    await expect(time).toHaveAttribute('datetime', start);
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(card).toHaveAttribute('lang', 'ar-EG');
    await expect(page.getByRole('combobox', { name: 'Time zone' })).toHaveText(
        'Sydney',
    );
});

test('long translated actions stay readable and usable at touch size', async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto('/#localisation');
    await page.getByRole('button', { name: 'Touch', exact: true }).click();
    await page.getByRole('switch', { name: 'Long labels' }).click();
    await page.getByRole('combobox', { name: 'Language' }).click();
    await page.getByRole('option', { name: 'Français' }).click();
    const action = page.getByRole('button', {
        name: 'Confirmer la réservation de cette salle de réunion',
    });
    expect(
        await action.evaluate(
            (el) =>
                el.scrollWidth <= el.clientWidth &&
                el.scrollHeight <= el.clientHeight &&
                document.documentElement.scrollWidth <= innerWidth,
        ),
    ).toBe(true);
    await action.click();
    await expect(
        page.getByRole('button', { name: 'Modifier la réservation' }),
    ).toBeVisible();
});

test('microcopy keeps each revision when comparing examples and resets only the active draft', async ({
    page,
}) => {
    await page.goto('/#content');
    const preview = page.getByRole('region', { name: 'Preview' });
    const heading = page.getByRole('textbox', { name: 'Heading' });
    const original = preview.getByRole('button', { name: 'Original' });
    const revision = preview.getByRole('button', { name: 'Revision' });
    await original.click();
    await expect(
        preview.getByRole('heading', { name: 'Are you sure?' }),
    ).toBeVisible();
    await heading.fill('Cancel the design review?');
    await expect(revision).toHaveAttribute('aria-pressed', 'true');
    await expect(
        preview.getByRole('heading', { name: 'Cancel the design review?' }),
    ).toBeVisible();
    await preview.getByRole('button', { name: 'Keep booking' }).click();
    await expect(preview.getByRole('status')).toContainText('Booking kept');
    await original.click();
    await expect(preview.getByRole('status')).not.toContainText('Booking kept');
    await revision.click();
    await expect(heading).toHaveValue('Cancel the design review?');

    await page.getByRole('tab', { name: 'Empty states' }).click();
    await expect(heading).toHaveValue('No rooms match your filters');
    await heading.fill('No matching rooms');
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(heading).toHaveValue('No rooms match your filters');
    await page.getByRole('tab', { name: 'Confirmations' }).click();
    await expect(heading).toHaveValue('Cancel the design review?');
});

test('microcopy keeps field hints and action names accessible as the wording changes', async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto('/#content');
    await page.getByRole('button', { name: 'Touch', exact: true }).click();
    await page.getByRole('tab', { name: 'Confirmations' }).press('ArrowRight');
    const preview = page.getByRole('region', { name: 'Preview' });
    await page.getByLabel('Field label', { exact: true }).fill('Event name');
    await page
        .getByLabel('Hint', { exact: true })
        .fill('Visible to all guests.');
    await expect(
        preview.getByRole('textbox', { name: 'Event name' }),
    ).toHaveAccessibleDescription('Visible to all guests.');
    const title = preview.getByRole('textbox', { name: 'Event name' });
    await title.fill('Test title');
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(
        preview.getByRole('textbox', { name: 'Meeting title' }),
    ).toHaveValue('Design review');
    await page.getByRole('tab', { name: 'Errors' }).click();
    const action = page.getByRole('textbox', { name: 'Action label' });
    await expect(action).toHaveValue('Retry');
    await action.fill(' ');
    await expect(preview.getByRole('button', { name: 'Retry' })).toBeVisible();
    const label = 'Try to load the room directory again';
    await action.fill(label);
    await preview.getByRole('button', { name: label }).click();
    await expect(preview.getByRole('status')).toContainText('12 rooms loaded');
    expect(
        await preview.evaluate(
            (el) =>
                el.scrollWidth <= el.clientWidth &&
                document.documentElement.scrollWidth <= innerWidth,
        ),
    ).toBe(true);
});

test('onboarding counts completed actions, preserves progress when skipped and resets locally', async ({
    page,
}) => {
    await page.goto('/#onboarding');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const progress = page.getByRole('progressbar', { name: 'Setup progress' });
    await button('Take a tour').click();
    await button('Next tip').click();
    await button('Next tip').click();
    await button('Got it').click();
    await expect(button('Take a tour')).toBeFocused();
    await expect(progress).toHaveAttribute('aria-valuenow', '0');
    await button('Book Acacia').click();
    await page.keyboard.press('Escape');
    await expect(button('Book Acacia')).toBeFocused();
    await expect(progress).toHaveAttribute('aria-valuenow', '0');

    await button('Favourite Acacia').click();
    await button('Favourite Darwinia').click();
    await expect(page.getByText('1 of 3 complete')).toBeVisible();
    await button('Skip for now').click();
    await expect(button('Resume setup')).toBeFocused();
    await button('Book Acacia').click();
    await button('Confirm booking').click();
    await page.getByRole('link', { name: 'Form workflows' }).click();
    await page
        .getByRole('link', { name: 'Onboarding and contextual help' })
        .click();
    await expect(button('Resume setup')).toBeVisible();
    await expect(button('Favourite Acacia')).toHaveAttribute(
        'aria-pressed',
        'true',
    );
    await expect(button('Cancel booking for Acacia')).toBeVisible();
    await button('Resume setup').click();
    await expect(page.getByText('2 of 3 complete')).toBeVisible();
    await page.getByRole('combobox', { name: 'Floor' }).click();
    await page.getByRole('option', { name: 'Level 1' }).click();
    await expect(progress).toHaveAttribute('aria-valuenow', '100');
    await expect(
        page.getByRole('heading', { name: 'Setup complete' }),
    ).toBeVisible();
    await button('Finish').click();
    await expect(button('Review setup')).toBeFocused();
    await button('Reset').click();
    await expect(progress).toHaveAttribute('aria-valuenow', '0');
    await expect(button('Favourite Acacia')).toHaveAttribute(
        'aria-pressed',
        'false',
    );
    await expect(button('Book Acacia')).toBeVisible();
});

test('contextual help follows the visible controls and returns keyboard focus on a narrow screen', async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto('/#onboarding');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    await button('Touch').click();
    await button('Skip for now').click();
    await button('Favourites').click();
    await button('Help').press('Enter');
    await expect(
        page.getByRole('dialog', { name: 'Room booking help' }),
    ).toBeVisible();
    await button('Show me how to save a favourite').press('Enter');
    const tip = page.getByRole('heading', { name: 'Save a favourite' });
    await expect(tip).toBeFocused();
    await expect(tip).toHaveAccessibleDescription(/Show all rooms/);
    await expect(button('Try it')).toBeInViewport({ ratio: 1 });
    await button('Try it').press('Enter');
    await expect(button('Show all rooms')).toBeFocused();
    await page.keyboard.press('Enter');
    await button('Try it').press('Enter');
    await expect(button('Favourite Acacia')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(
        page.getByRole('heading', { name: 'Manage favourites' }),
    ).toBeVisible();
    await button('Back').click();
    await button('Try it').press('Enter');
    const floor = page.getByRole('combobox', { name: 'Floor' });
    await expect(floor).toBeFocused();
    await floor.press('Enter');
    await expect(floor).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(floor).toHaveAttribute('aria-expanded', 'false');
    await expect(
        page.getByRole('heading', { name: 'Choose a floor' }),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(button('Help')).toBeFocused();
});

test('booking tips adapt to confirmed changes and leave the room unchanged on dismissal', async ({
    page,
}) => {
    await page.goto('/#onboarding');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    await page.getByRole('button', { name: /Book a room Incomplete/ }).click();
    await button('Book Acacia').click();
    await button('Confirm booking').click();
    const help = page.getByRole('heading', { name: 'Change your booking' });
    await expect(help).toHaveAccessibleDescription(/Cancel.*Acacia/);
    await button('Move here to Darwinia').click();
    await button('Keep booking').click();
    await expect(button('Cancel booking for Acacia')).toBeVisible();
    await button('Move here to Darwinia').click();
    await button('Move booking').click();
    await expect(help).toHaveAccessibleDescription(
        /switch from Darwinia to Acacia/,
    );
    await button('Cancel booking for Darwinia').click();
    await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Cancel booking' })
        .click();
    await expect(button('Book Darwinia')).toBeVisible();
    await expect(page.getByText('1 of 3 complete')).toBeVisible();
});

test('connectivity keeps a queued note through failure and syncs it on retry', async ({
    page,
}) => {
    await page.clock.install();
    await page.goto('/#connectivity');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const note = page.getByRole('textbox', { name: 'Room note' });
    const fail = page.getByRole('switch', { name: /Fail next recovery/ });
    const power = page.getByRole('switch', { name: 'Display power' });
    await page.getByRole('button', { name: /^Disconnect/ }).click();
    await expect(power).toBeDisabled();
    await expect(page.getByText('4 of 8 seats')).toBeVisible();
    await note.fill('The adapter is beside the display.');
    await button('Queue note').click();
    await expect(note).not.toBeEditable();
    await fail.check();
    await button('Reconnect').click();
    await expect(page.getByRole('status')).toContainText('Reconnecting');
    await page.clock.fastForward(1600);
    await expect(page.getByRole('status')).toContainText(
        'Could not reach the room',
    );
    await expect(fail).not.toBeChecked();
    await expect(button('Cancel sync')).toBeEnabled();
    await expect(power).toBeDisabled();
    await button('Retry').click();
    await page.clock.fastForward(1600);
    await expect(page.getByRole('status')).toContainText('Queued note synced.');
    await expect(note).toHaveValue('The adapter is beside the display.');
    await expect(note).toBeEditable();
    await expect(button('Save note')).toBeDisabled();
    await expect(power).toBeEnabled();
    await expect(page.getByText('6 of 8 seats')).toBeVisible();
});

test('stale readings block commands and a cancelled sync stays a draft', async ({
    page,
}) => {
    await page.clock.install();
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto('/#connectivity');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    await button('Touch').click();
    await page.getByRole('button', { name: /^Pause updates/ }).click();
    await expect(button('Refresh')).toBeFocused();
    await expect(button('Refresh')).toBeInViewport({ ratio: 1 });
    await expect(
        page.getByRole('switch', { name: 'Display power' }),
    ).toBeDisabled();
    const note = page.getByRole('textbox', { name: 'Room note' });
    await note.fill('Keep this draft');
    await button('Queue note').click();
    await button('Cancel sync').click();
    await button('Refresh').click();
    await page.clock.fastForward(1600);
    await expect(note).toHaveValue('Keep this draft');
    await expect(button('Save note')).toBeEnabled();
    await button('Save note').click();
    await expect(page.getByText('Note saved to Banksia.')).toBeVisible();
});

test('a missing display reply is reconciled once and an interrupted reconnect cannot overwrite a reset', async ({
    page,
}) => {
    await page.clock.install();
    await page.goto('/#connectivity');
    const power = page.getByRole('switch', { name: 'Display power' });
    const reconnect = page.getByRole('button', {
        name: 'Reconnect',
        exact: true,
    });
    await expect(power).toBeChecked();
    await page.getByRole('button', { name: /^Interrupt a command/ }).click();
    await expect(page.getByText('Unknown', { exact: true })).toBeVisible();
    await expect(power).toBeHidden();
    await reconnect.click();
    await page.clock.fastForward(1600);
    await expect(power).not.toBeChecked();
    await expect(page.getByRole('status')).toContainText(
        'Display confirmed off.',
    );
    await power.press('Space');
    await expect(page.getByText(/Waiting for the display/)).toBeVisible();
    await expect(power).toBeFocused();
    await expect(power).toBeDisabled();
    await page.keyboard.press('Space');
    await expect(power).toBeChecked();
    await page.getByRole('button', { name: /^Disconnect/ }).click();
    await page.clock.fastForward(1400);
    await expect(power).toBeHidden();
    await reconnect.click();
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await page.clock.fastForward(1600);
    await expect(power).toBeChecked();
    await expect(page.getByRole('status')).toBeEmpty();
    await expect(page.getByText('4 of 8 seats')).toBeVisible();
});

test('live booking updates merge untouched fields and preserve the cursor in a draft', async ({
    page,
}) => {
    await page.clock.install();
    await page.goto('/#collaboration');
    const title = page.getByRole('textbox', { name: 'Booking title' });
    const setup = page.getByRole('textbox', { name: 'Room setup' });
    const saved = page.getByRole('region', { name: 'Saved booking' });
    await page.getByRole('switch', { name: /Delay updates/ }).check();
    await page.getByRole('button', { name: /^Change setup/ }).click();
    await title.fill('Planning session');
    await title.press('Home');
    await page.clock.fastForward(5100);
    await expect(title).toBeFocused();
    await title.pressSequentially('Q3 ');
    await expect(title).toHaveValue('Q3 Planning session');
    await expect(setup).toHaveValue('Two tables of four');
    await expect(saved).toContainText('Quarterly planning');
    await page.getByRole('button', { name: 'Save booking' }).press('Enter');
    await expect(
        page.getByText('All changes saved', { exact: true }),
    ).toBeFocused();
    await expect(saved).toContainText('Q3 Planning session');
    await expect(saved).toContainText('Two tables of four');
    await expect(saved).toContainText('Version 3');
});

test('overlapping edits require separate decisions and a later change reopens review', async ({
    page,
}) => {
    await page.clock.install();
    await page.setViewportSize({ width: 320, height: 560 });
    await page.goto('/#collaboration');
    const button = (name: string | RegExp) =>
        page.getByRole('button', { name });
    const save = button('Save booking');
    const title = page.getByRole('textbox', { name: 'Booking title' });
    const setup = page.getByRole('textbox', { name: 'Room setup' });
    const review_title = page.getByRole('group', {
        name: 'Review booking title',
    });
    const review_setup = page.getByRole('group', { name: 'Review room setup' });
    await button('Touch').click();
    const delay = page.getByRole('switch', { name: /Delay updates/ });
    await delay.check();
    await button(/^Change title/).click();
    await setup.click();
    await setup.fill('Four pairs of desks');
    await page.clock.fastForward(5100);
    await expect(setup).toBeFocused();
    await expect(setup).toBeInViewport({ ratio: 1 });
    await delay.uncheck();
    await expect(title).toHaveValue('Q3 planning workshop');
    await expect(review_title).toContainText('Quarterly planning');
    await button(/^Change setup/).click();
    await expect(save).toBeDisabled();
    await review_title.getByRole('button', { name: 'Keep mine' }).click();
    await expect(title).toBeFocused();
    await expect(save).toBeDisabled();
    await review_setup.getByRole('button', { name: 'Use Maya’s' }).click();
    await expect(setup).toHaveValue('Two tables of four');
    await expect(save).toBeEnabled();
    await button(/^Change title/).click();
    await expect(save).toBeDisabled();
    await expect(review_title).toContainText('Strategy workshop');
    await expect(review_title).toContainText('Team planning session');
    await title.fill('Q3 team planning');
    await button('Keep mine').click();
    await save.click();
    const saved = page.getByRole('region', { name: 'Saved booking' });
    await expect(saved).toContainText('Q3 team planning');
    await expect(saved).toContainText('Two tables of four');
});

test('delayed edits protect a newer save and matching edits need no review', async ({
    page,
}) => {
    await page.clock.install();
    await page.goto('/#collaboration');
    const change = page.getByRole('button', { name: /^Change title/ });
    const title = page.getByRole('textbox', { name: 'Booking title' });
    const save = page.getByRole('button', { name: 'Save booking' });
    await page.getByRole('switch', { name: /Delay updates/ }).check();
    await change.click();
    await save.click();
    await page.clock.fastForward(5100);
    await expect(page.getByRole('status')).toContainText(
        'Maya needs to review',
    );
    await expect(title).toHaveValue('Q3 planning workshop');
    await expect(
        page.getByRole('region', { name: 'Saved booking' }),
    ).toContainText('Version 2');
    await change.click();
    await title.fill('Strategy workshop');
    await page.clock.fastForward(5100);
    await expect(page.getByText('All changes saved')).toBeVisible();
    await expect(save).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Keep mine' })).toBeHidden();
    await change.click();
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await page.clock.fastForward(5100);
    await expect(
        page.getByRole('region', { name: 'Saved booking' }),
    ).toContainText('Version 1');
});

test('visitor arrival options retain choices and reveal a hidden registration error', async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 650 });
    await page.goto('/#empty-states');
    const button = (name: string | RegExp) =>
        page.getByRole('button', { name });
    await button('Touch').click();
    await button('Add visitor').click();
    const name = page.getByRole('textbox', { name: 'Visitor name' });
    await expect(name).toBeFocused();
    await name.fill('Maya Chen');
    const options = button(/^Arrival options/);
    const registration = page.getByRole('textbox', {
        name: 'Vehicle registration',
    });
    await expect(options).toHaveAttribute('aria-expanded', 'false');
    await options.press('Enter');
    await expect(registration).toBeHidden();
    await page.getByRole('checkbox', { name: 'Print a visitor badge' }).check();
    await page.getByRole('checkbox', { name: 'Reserve parking' }).check();
    await registration.fill('   ');
    await options.click();
    await expect(options).toContainText('Visitor badge');
    await expect(options).toContainText('Registration required');
    await button('Save visitor').click();
    await expect(options).toHaveAttribute('aria-expanded', 'true');
    await expect(registration).toBeFocused();
    await expect(registration).toBeInViewport({ ratio: 1 });
    await expect(registration).toHaveAttribute('aria-invalid', 'true');
    await registration.fill('MC 482');
    await options.click();
    await expect(options).toContainText('MC 482');
    await button('Save visitor').click();
    const visitor = page.getByRole('listitem').filter({ hasText: 'Maya Chen' });
    await expect(visitor).toContainText('Parking · MC 482');
    await expect(visitor).toContainText('Visitor badge');
    await button('Check in Maya Chen').click();
    await expect(
        page.getByRole('heading', { name: 'Everyone has checked in' }),
    ).toBeVisible();
    await button('View checked-in visitors').click();
    await expect(visitor).toBeVisible();
});

test('clearing a visitor search restores only the selected arrival list', async ({
    page,
}) => {
    await page.goto('/#empty-states');
    const button = (name: string | RegExp) =>
        page.getByRole('button', { name });
    await button(/^Waiting for arrivals/).click();
    await expect(
        page.getByRole('heading', { name: 'No check-ins yet' }),
    ).toBeVisible();
    await button('View expected visitors').click();
    await expect(button(/^Expected$/)).toBeFocused();
    await button('Check in Asha Patel').click();
    await button(/^Checked in$/).click();
    const search = page.getByRole('searchbox', { name: 'Search visitors' });
    await search.fill('Harbour');
    await expect(
        page.getByText('No checked-in visitors match “Harbour”.'),
    ).toBeVisible();
    await button('Clear search').click();
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('');
    await expect(button(/^Checked in$/)).toHaveAttribute(
        'aria-pressed',
        'true',
    );
    await expect(page.getByText('Asha Patel')).toBeVisible();
    await expect(page.getByText('Liam Chen')).toBeHidden();
});

test('cancelling a new visitor preserves the search and disabled parking omits the plate', async ({
    page,
}) => {
    await page.goto('/#empty-states');
    const button = (name: string | RegExp) =>
        page.getByRole('button', { name });
    await button(/^No matches/).click();
    await button('Add visitor').click();
    await button('Cancel').click();
    await expect(page.getByRole('searchbox')).toHaveValue('Banksia');
    await button('Add visitor').click();
    await page.getByRole('textbox', { name: 'Visitor name' }).fill('Alex Lee');
    await button(/^Arrival options/).click();
    const parking = page.getByRole('checkbox', { name: 'Reserve parking' });
    await parking.check();
    await page
        .getByRole('textbox', { name: 'Vehicle registration' })
        .fill('AL 876');
    await parking.uncheck();
    await button('Save visitor').click();
    const visitor = page.getByRole('listitem').filter({ hasText: 'Alex Lee' });
    await expect(visitor).toBeVisible();
    await expect(visitor).not.toContainText('AL 876');
    await expect(visitor).not.toContainText('Parking');
});

test('a background export completes without taking focus and stays downloadable after the toast expires', async ({
    page,
}) => {
    await page.clock.install();
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto('/#jobs');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    await button('Touch').click();
    await page.getByRole('combobox', { name: 'Building' }).click();
    await page.getByRole('option', { name: 'North Tower' }).click();
    await button('Start export').click();
    await expect(page.getByRole('progressbar')).not.toHaveAttribute(
        'aria-valuenow',
        /\d/,
    );
    await page.getByRole('link', { name: 'View room table' }).click();
    const search = page.getByPlaceholder('Search rooms');
    await search.fill('Banksia');
    await page.clock.fastForward(7300);
    await expect(
        page
            .getByRole('region', { name: 'Notifications' })
            .getByText('North Tower export is ready.'),
    ).toBeVisible();
    await expect(search).toBeFocused();
    await page.clock.fastForward(5500);
    await expect(button('View jobs')).toBeHidden();
    await page
        .getByRole('link', {
            name: /view background jobs.*North Tower.*Ready/i,
        })
        .click();
    const download = page.waitForEvent('download');
    await button('Download North Tower CSV').click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('rooms-north-tower.csv');
    const csv = await readFile(await file.path(), 'utf8');
    const [header, ...rows] = csv.split('\r\n');
    expect(header).toBe('Room,Building,Floor,Seats,Status');
    expect(rows).toHaveLength(12);
    expect(rows.every((row) => row.split(',')[1] === 'North Tower')).toBe(true);
});

test('cancelling both exports also stops a queued job promoted in the same frame', async ({
    page,
}) => {
    await page.goto('/#jobs');
    await page.getByRole('button', { name: 'Start export' }).click();
    await page.getByRole('combobox', { name: 'Building' }).click();
    await page.getByRole('option', { name: 'South Tower' }).click();
    await page.getByRole('button', { name: 'Queue export' }).click();
    const cancel = page.getByRole('button', { name: /Cancel .* export/ });
    await expect(cancel).toHaveCount(2);
    await cancel.evaluateAll((buttons: HTMLButtonElement[]) =>
        buttons.forEach((button) => button.click()),
    );
    await expect(
        page.getByRole('article').filter({ hasText: 'Cancelled' }),
    ).toHaveCount(2);
});

test('two resumes in one frame cannot leave an export running after reset', async ({
    page,
}) => {
    await page.clock.install();
    await page.goto('/#jobs');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    await button('Start export').click();
    await page.clock.fastForward(2600);
    await button('Pause All buildings export').click();
    // The old Resume button can still dispatch a second click before Angular renders.
    await button('Resume All buildings export').evaluate(
        (el: HTMLButtonElement) => {
            el.click();
            el.click();
        },
    );
    await button('Reset').click();
    await page.goto('/#tables');
    await page.clock.runFor(15000);
    await expect(page.getByText('All buildings export is ready.')).toHaveCount(
        0,
    );
});

test('pausing runs the next export and cancelling it restores the first checkpoint', async ({
    page,
}) => {
    await page.clock.install();
    await page.goto('/#jobs');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const all = page.getByRole('article', { name: 'All buildings export' });
    const south = page.getByRole('article', { name: 'South Tower export' });
    await button('Start export').click();
    await expect(button('Queue export')).toBeDisabled();
    await page.getByRole('combobox', { name: 'Building' }).click();
    await page.getByRole('option', { name: 'South Tower' }).click();
    await button('Queue export').click();
    await expect(south).toContainText('Queued');
    await page.clock.fastForward(3100);
    await button('Pause All buildings export').click();
    const checkpoint = await all
        .getByRole('progressbar')
        .getAttribute('aria-valuenow');
    expect(Number(checkpoint)).toBeGreaterThan(0);
    await page.clock.fastForward(2200);
    await expect(all).toContainText('Paused');
    await expect(south).toContainText('Running');
    await button('Resume All buildings export').click();
    await expect(all).toContainText('Queued');
    await button('Cancel South Tower export').click();
    await expect(south).toContainText('Cancelled');
    await expect(all.getByRole('progressbar')).toHaveAttribute(
        'aria-valuenow',
        String(checkpoint),
    );
    await page.clock.fastForward(13000);
    await expect(button('Download All buildings CSV')).toBeEnabled();
    await expect(button('Download South Tower CSV')).toBeHidden();
    await button('Restart South Tower export').click();
    await expect(south).toContainText('Preparing');
    await button('Reset').click();
    await page.clock.fastForward(15000);
    await expect(page.getByText('No exports yet')).toBeVisible();
    await expect(page.getByRole('article')).toHaveCount(0);
});

test('an export failure survives page changes and retry completes only the remaining rooms', async ({
    page,
}) => {
    await page.clock.install();
    await page.goto('/#jobs');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const fail = page.getByRole('switch', { name: /Fail next export/ });
    await fail.check();
    await button('Start export').click();
    await expect(fail).not.toBeChecked();
    await page.getByRole('link', { name: 'Feedback', exact: true }).click();
    await expect(button('Refresh')).toBeVisible();
    await page.clock.fastForward(7500);
    await expect(
        page
            .getByRole('region', { name: 'Notifications' })
            .getByText(/All buildings export failed/),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Playground', exact: true }).click();
    await page.clock.fastForward(6000);
    await button('View jobs').click();
    const progress = page.getByRole('progressbar', {
        name: 'All buildings export',
    });
    await expect(progress).toHaveAttribute('aria-valuenow', '50');
    await expect(page.getByText(/remaining 12 rooms/)).toBeVisible();
    await button('Retry All buildings export').click();
    await expect(progress).toHaveAttribute('aria-valuenow', '50');
    await page.clock.fastForward(6200);
    await expect(button('Download All buildings CSV')).toBeEnabled();
    await button('Remove All buildings export').click();
    await expect(button('Start export')).toBeEnabled();
});

test('correcting an earlier import row moves a duplicate error to the later row', async ({
    page,
}) => {
    await page.goto('/#imports');
    await page.getByLabel('Room file').setInputFiles({
        name: 'rooms.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(
            'Room,Building,Floor,Seats,Status\nAcacia,North Tower,1,0,Available\nAcacia,North Tower,2,4,Available',
        ),
    });
    await page.getByRole('button', { name: 'Edit row 2' }).click();
    await page.getByRole('textbox', { name: 'Seats' }).fill('6');
    await page.getByRole('button', { name: 'Apply changes' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Edit row 3' }).click();
    await expect(page.getByRole('dialog')).toContainText('Duplicate room name');
});

test('partial room imports keep successful rows and export corrections exactly once', async ({
    page,
}) => {
    await page.goto('/#imports');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const download = async (name: string) => {
        const file = page.waitForEvent('download');
        await button(name).click();
        return readFile(await (await file).path(), 'utf8');
    };
    const errors = await download('Download errors');
    expect(errors.split('\n')).toHaveLength(3);
    expect(errors).toContain('3,Banksia');
    expect(errors).toContain('5,Acacia');
    await button('Import 4 rooms').click();
    await expect(page.getByRole('status')).toContainText('4 of 6 imported');
    await expect(button('Edit row 2')).toBeHidden();
    await expect(button('Import rooms')).toBeDisabled();
    await button('Edit row 3').click();
    const seats = page.getByRole('textbox', { name: 'Seats' });
    await expect(seats).toBeFocused();
    await seats.fill('2.5');
    await button('Apply changes').click();
    await expect(seats).toHaveAttribute('aria-invalid', 'true');
    await seats.fill('8');
    await button('Apply changes').click();
    await expect(page.getByRole('status')).toContainText('1 ready');
    await button('Edit row 5').click();
    const room = page.getByRole('textbox', { name: 'Room' });
    await room.fill(' acacia ');
    await button('Apply changes').click();
    await expect(room).toHaveAttribute('aria-invalid', 'true');
    await room.fill('Waratah, East');
    await button('Apply changes').click();
    await button('Import 2 rooms').click();
    await expect(page.getByRole('status')).toContainText('6 of 6 imported');
    const rooms = await download('Download imported rooms');
    expect(rooms.split('\n')).toHaveLength(7);
    expect(rooms).toContain('Banksia,North Tower,3,8,In use');
    expect(rooms).toContain('"Waratah, East",South Tower,4,6,Offline');
});

test('bulk column matching requires unique sources and preserves edits on mobile', async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto('/#imports');
    await page.getByRole('button', { name: 'Touch' }).click();
    await page.getByLabel('Room file').setInputFiles({
        name: 'reception.tsv',
        mimeType: 'text/tab-separated-values',
        buffer: Buffer.from(
            'Status\tName\tFloor\tSeats\tBuilding\tNotes\r\nAvailable\t"Hall ""A"""\t2\t12\tNorth Tower\tnear lift',
        ),
    });
    const match = async (field: string, source: string) => {
        await page.getByRole('combobox', { name: field, exact: true }).click();
        await page.getByRole('option', { name: source, exact: true }).click();
    };
    const table = page.getByRole('table', { name: 'Room preview' });
    await expect(
        page.getByRole('button', { name: /4 of 5 matched/ }),
    ).toBeVisible();
    await expect(
        page.getByRole('combobox', { name: 'Room', exact: true }),
    ).toHaveAttribute('aria-invalid', 'true');
    await match('Room', 'Seats');
    await expect(table).toBeHidden();
    await match('Room', 'Name');
    await match('Seats', 'Seats');
    await expect(table).toContainText('Hall "A"');
    await page.getByRole('button', { name: 'Edit row 2' }).click();
    await page.getByRole('textbox', { name: 'Seats' }).fill('15');
    await page.getByRole('button', { name: 'Apply changes' }).click();
    await match('Room', 'Notes');
    await expect(table).toContainText('near lift');
    await expect(table).toContainText('15');
    await expect(
        page.getByRole('button', { name: 'Import 1 room' }),
    ).toBeEnabled();
});

test('an error report preserves all five fields and ignores its own issue text on re-import', async ({
    page,
}) => {
    await page.goto('/#imports');
    const picker = page.getByLabel('Room file');
    const values = [
        '-' + 'x'.repeat(40),
        "'" + 'b'.repeat(119),
        '=1',
        '+4',
        '@Busy',
    ];
    const header = 'Room,Building,Floor,Seats,Status,Room (PlaceOS escaped)';
    // A near-limit input still fits after the report adds 100 issue descriptions.
    const row = Array(5).fill('界'.repeat(66)).join(',') + ',extra';
    const input = [
        header,
        values.join(',') + ',extra',
        ...Array(99).fill(row),
    ].join('\n');
    const upload = (name: string, buffer: Buffer) =>
        picker.setInputFiles({ name, mimeType: 'text/csv', buffer });
    await upload('rooms.csv', Buffer.from(input));
    const cells = page.locator(
        'tbody tr:first-child td:not(.validation):not(:last-child) span:last-child',
    );
    await expect(cells).toHaveText(values);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download errors' }).click();
    const csv = await readFile(await (await download).path());
    expect(csv.toString().split('\n')[1].split(',').slice(1, 6)).toEqual(
        values.map((value) => "'" + value),
    );
    expect(csv.length).toBeGreaterThan(100 * 1024);
    await upload(
        'oversize.csv',
        Buffer.from(input.replaceAll('界'.repeat(66), '界'.repeat(70))),
    );
    await expect(page.getByRole('alert')).toContainText('up to 100 KB');
    await upload('report.csv', csv);
    await expect(page.getByText('report.csv', { exact: false })).toBeVisible();
    await expect(cells).toHaveText(values);
    const oversized = Buffer.from(
        csv.toString().replaceAll('界'.repeat(66), '界'.repeat(69)),
    );
    expect(oversized.length).toBeLessThan(100 * 1024 + 20000);
    await upload('large-report.csv', oversized);
    await expect(page.getByRole('alert')).toContainText('up to 100 KB');
});

test('imported room names keep literal prefixes through a spreadsheet-safe export', async ({
    page,
}) => {
    await page.goto('/#imports');
    const picker = page.getByLabel('Room file');
    const upload = (buffer: Buffer) =>
        picker.setInputFiles({
            name: 'rooms.csv',
            mimeType: 'text/csv',
            buffer,
        });
    const names = ['-North Studio', "'-North Studio", '+Suite'];
    await upload(
        Buffer.from(
            [
                'Room,Building,Floor,Seats,Status',
                ...names.map((name) => name + ',North Tower,1,4,Available'),
            ].join('\n'),
        ),
    );
    await page.getByRole('button', { name: 'Import 3 rooms' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download imported rooms' }).click();
    const csv = await readFile(await (await download).path());
    expect(csv.toString()).toContain("\n'-North Studio,");
    await upload(csv);
    await expect(page.getByRole('status')).toContainText('3 ready');
    await expect(page.locator('tbody td.name span:last-child')).toHaveText(
        names,
    );
});

test('a malformed room file preserves the preview and the room template round-trips', async ({
    page,
}) => {
    await page.goto('/#imports');
    const picker = page.getByLabel('Room file');
    await picker.setInputFiles({
        name: 'broken.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(
            'Room,Building,Floor,Seats,Status\n"unfinished,North Tower,1,4,Available',
        ),
    });
    await expect(page.getByRole('alert')).toContainText('closing quote');
    await expect(
        page.getByRole('button', { name: 'Import 4 rooms' }),
    ).toBeHidden();
    await page.getByRole('button', { name: 'Return to preview' }).click();
    await expect(
        page.getByRole('button', { name: 'Import 4 rooms' }),
    ).toBeEnabled();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download template' }).click();
    await picker.setInputFiles({
        name: 'template.csv',
        mimeType: 'text/csv',
        buffer: await readFile(await (await download).path()),
    });
    await expect(page.getByRole('status')).toContainText('2 ready');
    await page.getByRole('button', { name: 'Import 2 rooms' }).click();
    await expect(
        page.getByRole('heading', { name: 'Import complete' }),
    ).toBeVisible();
});

test('undo restores the latest search and earlier deletions remain recoverable after the toast closes', async ({
    page,
}) => {
    await page.clock.install();
    await page.goto('/#recovery');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    await button('Delete Team meetings').click();
    await button('Delete Focus rooms').click();
    await expect(
        page
            .locator('.toast-message')
            .filter({ hasText: 'Focus rooms moved to Recently deleted.' }),
    ).toBeVisible();
    const undo = button('Undo');
    await expect(undo).toHaveCount(1);
    await undo.focus();
    await page.clock.fastForward(5100);
    await undo.press('Enter');
    const focus = page.getByRole('article', { name: 'Focus rooms' });
    await expect(focus).toBeFocused();
    await expect(focus).toContainText('South Tower · 1–2 seats');
    await expect(button('Restore Team meetings')).toBeVisible();

    await button('Delete Training spaces').click();
    await expect(
        page
            .locator('.toast-message')
            .filter({ hasText: 'Training spaces moved to Recently deleted.' }),
    ).toBeVisible();
    await page.clock.fastForward(5100);
    await expect(undo).toHaveCount(0);
    await button('Restore Training spaces').click();
    await button('Restore Team meetings').click();
    const saved = page.getByRole('region', { name: /^Saved/ });
    await expect(saved.getByRole('heading', { level: 4 })).toHaveText([
        'Team meetings',
        'Focus rooms',
        'Training spaces',
    ]);
});

test('recovery deadlines expire together and a restored search gets a new window on deletion', async ({
    page,
}) => {
    await page.goto('/#recovery');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const jump = button('Jump to next expiry');
    await button('Delete Team meetings').click();
    await button('Delete Focus rooms').click();
    await jump.click();
    await expect(page.getByRole('status')).toContainText('Boardrooms');
    await expect(button('Restore Boardrooms')).toHaveCount(0);
    await expect(page.getByText('29 days left')).toHaveCount(2);
    await button('Restore Client visits').click();
    await button('Delete Client visits').click();
    await jump.click();
    await expect(page.getByRole('status')).toContainText(
        'Team meetings, Focus rooms',
    );
    await expect(page.getByText('1 day left')).toBeVisible();
    await jump.click();
    await expect(page.getByText('No deleted searches')).toBeVisible();
    await expect(jump).toHaveCount(0);
    await expect(button('Undo')).toHaveCount(0);
    await button('Reset sample').click();
    await expect(button('Restore Boardrooms')).toBeVisible();
    await expect(button('Delete Team meetings')).toBeVisible();
});

test('permanent deletion names the search, focuses the safe choice and cannot be undone on mobile', async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.clock.install();
    await page.goto('/#recovery');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    await button('Touch').click();
    await expect(button('Delete Focus rooms')).toBeVisible();
    await page.clock.pauseAt(new Date(Date.now() + 60000));
    await button('Delete Focus rooms').click();
    await page.clock.runFor(32);
    const trigger = button('Permanently delete Focus rooms');
    await trigger.click();
    await page.clock.runFor(32);
    await expect(
        page.getByRole('dialog', { name: /Focus rooms/ }),
    ).toHaveAccessibleDescription(/cannot restore/);
    await expect(button('Keep search')).toBeFocused();
    await page.keyboard.press('Escape');
    await page.clock.runFor(32);
    await expect(trigger).toBeFocused();
    await expect(button('Undo')).toBeVisible();
    await trigger.click();
    await page.clock.runFor(32);
    await button('Delete permanently').click();
    await page.clock.runFor(300);
    await expect(
        page.getByRole('heading', { name: /Recently deleted/ }),
    ).toBeFocused();
    await expect(
        page
            .locator('.toast-message')
            .filter({ hasText: 'Focus rooms permanently deleted.' }),
    ).toBeVisible();
    await expect(button('Undo')).toHaveCount(0);
    await expect(button('Restore Focus rooms')).toHaveCount(0);
    await expect(button('Delete Focus rooms')).toHaveCount(0);
    await expect(button('Restore Boardrooms')).toBeVisible();
});

test('a saved default restores room filters and column order without restoring a selection or page', async ({
    page,
}) => {
    await page.goto('/#views');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    await button('Columns').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('checkbox', { name: 'Floor' }).uncheck();
    await button('Move Seats up').press('Enter');
    await expect(button('Move Seats up')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(button('Move Seats down')).toBeFocused();
    await button('Apply columns').click();
    await expect(button('Columns')).toBeFocused();
    await page.getByRole('combobox', { name: 'Rows per page' }).click();
    await page.getByRole('option', { name: '10' }).click();
    await button('Next page').click();
    await page.getByRole('checkbox', { name: 'Select this page' }).check();
    await button('View actions').click();
    await page.getByRole('menuitem', { name: 'Save as new view' }).click();
    const field = page.getByLabel('View name');
    await expect(field).toBeFocused();
    await field.fill(' available NOW ');
    await button('Save view').click();
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await field.fill('Capacity');
    await page.getByLabel('Make this my default view').check();
    await button('Save view').click();
    await expect(button('Switch view, Capacity')).toBeVisible();
    await expect(page.locator('.pagination output')).toHaveText(
        '1–10 of 12 rooms',
    );
    await expect(button('Bulk actions')).toHaveCount(0);
    await page.getByRole('link', { name: 'Tables', exact: true }).click();
    await page
        .getByRole('link', { name: 'Saved views and personalisation' })
        .click();
    await expect(button('Switch view, Capacity')).toBeVisible();
    await expect(button('Favourite Capacity')).toHaveAttribute(
        'aria-pressed',
        'true',
    );
    await expect(
        page.getByRole('columnheader', { name: 'Seats' }),
    ).toHaveAttribute('aria-sort', 'descending');
    await expect(page.getByRole('columnheader', { name: 'Floor' })).toHaveCount(
        0,
    );
    await expect(page.getByRole('columnheader').nth(2)).toHaveAccessibleName(
        'Seats',
    );
    await expect(page.getByRole('rowheader').first()).toContainText('Wattle');
    await expect(page.getByRole('rowheader')).toHaveCount(10);
});

test('a shared room view keeps personal defaults separate and private copies survive unsharing', async ({
    page,
}) => {
    await page.goto('/#views');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    const view = page.getByRole('menuitem', { name: /Available now/ });
    await button('Share').click();
    await button('Share view').click();
    await button('Mia Chen').click();
    await button('Switch view, All rooms').click();
    await expect(
        page.getByRole('menuitem', { name: /North Tower/ }),
    ).toHaveCount(0);
    await view.click();
    await expect(button('Favourite Available now')).toHaveAttribute(
        'aria-pressed',
        'false',
    );
    await button('Make default').click();
    await page.getByRole('searchbox').fill('Wattle');
    await expect(button('Save changes')).toHaveCount(0);
    await expect(button('View actions')).toHaveCount(0);
    await button('Save as').click();
    await page.getByLabel('View name').fill('My shortlist');
    await button('Save view').click();
    await button('You').click();
    await expect(page.getByRole('searchbox')).toHaveValue('');
    await page.getByRole('searchbox').fill('Acacia');
    await button('Save changes').click();
    await button('Update shared view').click();
    await button('Mia Chen').click();
    await expect(page.getByRole('searchbox')).toHaveValue('Acacia');
    await button('You').click();
    await button('Shared').click();
    await button('Stop sharing').click();
    await button('Mia Chen').click();
    await button('Switch view, All rooms').click();
    await expect(view).toHaveCount(0);
    await page.getByRole('menuitem', { name: /My shortlist/ }).click();
    await expect(page.getByRole('searchbox')).toHaveValue('Wattle');
});

test('mobile room views protect drafts and fall back to room name when the sort column is hidden', async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto('/#views');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    await button('Touch').click();
    await button('Columns').click();
    await page.getByRole('checkbox', { name: 'Seats', exact: true }).uncheck();
    await expect(
        page.getByText('Hiding the sorted column will sort rooms by name.'),
    ).toBeVisible();
    await button('Apply columns').click();
    await expect(page.getByRole('rowheader').first()).toContainText('Acacia');
    await expect(page.getByRole('rowheader').first()).not.toContainText(
        'seats',
    );
    await button('Mia Chen').click();
    await expect(button('Keep editing')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(button('Save changes')).toBeVisible();
    await button('Revert').click();
    await button('Discard changes').click();
    await expect(page.getByRole('rowheader').first()).toContainText('24 seats');
    await button('View actions').click();
    await page.getByRole('menuitem', { name: 'Rename view' }).click();
    await page.getByLabel('View name').fill('Free rooms');
    await button('Rename').click();
    await expect(button('Switch view, Free rooms')).toBeVisible();
    await button('View actions').click();
    await page.getByRole('menuitem', { name: 'Delete view' }).click();
    await button('Delete view').click();
    await expect(button('Switch view, All rooms')).toBeFocused();
});

test('a capacity conflict needs a valid revision from the requester before approval', async ({
    page,
}) => {
    await page.goto('/#approvals');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    await page.getByRole('button', { name: /Team workshop/ }).click();
    await expect(button('Approve')).toBeDisabled();
    await button('Request changes').click();
    const note = page.getByRole('textbox', { name: 'What needs to change?' });
    await note.fill('   ');
    await button('Send request').click();
    await expect(note).toBeFocused();
    await expect(note).toHaveAttribute('aria-invalid', 'true');
    await note.fill('Limit the workshop to 16 people.');
    await button('Send request').click();
    await expect(button('Approve')).toHaveCount(0);
    await expect(button('Revise request')).toHaveCount(0);
    await button('Switch to Mia Nguyen').click();
    await button('Revise request').click();
    await expect(button('Resubmit request')).toBeDisabled();
    const count = page.getByLabel('Attendees');
    await count.fill('17');
    await button('Resubmit request').click();
    await expect(count).toHaveAttribute('aria-invalid', 'true');
    await count.fill('16');
    await button('Resubmit request').click();
    await expect(button('Approve')).toHaveCount(0);
    await button('Switch to Avery Chen').click();
    await button('Approve').click();
    await expect(button('Cancel')).toBeFocused();
    await button('Approve booking').click();
    await expect(
        page.getByRole('heading', { name: 'Team workshop, Approved' }),
    ).toBeFocused();
    await button('Show all (4)').click();
    const history = page.getByRole('region', { name: 'Request history' });
    await expect(history.getByRole('listitem')).toHaveCount(4);
    await expect(history).toContainText('18 attending');
    await expect(history).toContainText('Limit the workshop to 16 people.');
    await expect(history).toContainText('16 attending');
    await expect(button('Closed (2)')).toHaveAttribute('aria-pressed', 'true');
});

test('only the assigned reviewer can decide a delegated request and the rejection explains why', async ({
    page,
}) => {
    await page.goto('/#approvals');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    await button('Delegate').click();
    await button('Delegate review').click();
    const delegate = page.getByRole('combobox', { name: 'Delegate to' });
    await expect(delegate).toHaveAttribute('aria-invalid', 'true');
    await delegate.click();
    await expect(page.getByRole('option')).toHaveText([
        'Mia Nguyen',
        'Jordan Lee',
    ]);
    await page.getByRole('option', { name: 'Jordan Lee' }).click();
    await page.getByRole('textbox').fill('Please check the partner visit.');
    await button('Delegate review').click();
    await expect(button('Approve')).toHaveCount(0);
    await expect(button('Take back review')).toBeVisible();
    await button('Switch to Jordan Lee').click();
    await expect(button('Delegate')).toHaveCount(0);
    await expect(button('Take back review')).toHaveCount(0);
    await button('Reject').click();
    await button('Reject booking').click();
    const reason = page.getByLabel('Reason for rejection');
    await expect(reason).toHaveAttribute('aria-invalid', 'true');
    await reason.fill('The office is closed for maintenance.');
    await button('Reject booking').click();
    await expect(
        page.getByText(
            'Rejected by Jordan Lee. The office is closed for maintenance.',
        ),
    ).toBeVisible();
    await page.getByRole('combobox', { name: 'Preview as' }).click();
    await page.getByRole('option', { name: 'Avery Chen' }).click();
    await expect(button('Take back review')).toHaveCount(0);
    await expect(button('Approve')).toHaveCount(0);
    await expect(
        page.getByRole('region', { name: 'Request history' }),
    ).toContainText('Please check the partner visit.');
    await button('View open requests').click();
    await expect(
        page.getByRole('button', { name: /Team workshop/ }),
    ).toBeFocused();
    await expect(button('Delegate')).toBeVisible();
});

test('a mobile reviewer can cancel or recall a delegation and return to the same queue item', async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto('/#approvals');
    const button = (name: string) =>
        page.getByRole('button', { name, exact: true });
    await button('Touch').click();
    const entry = page.getByRole('button', { name: /Client briefing/ });
    await entry.click();
    const take = button('Take back review');
    await take.click();
    await page.keyboard.press('Escape');
    await expect(take).toBeFocused();
    await take.click();
    await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Take back review' })
        .click();
    await expect(button('Approve')).toBeEnabled();
    await expect(
        page.getByText(/took back the review from Mia Nguyen/),
    ).toBeVisible();
    await button('Requests').click();
    await expect(entry).toBeFocused();
    await expect(entry).toContainText('Your turn');
    await button('Reset sample').click();
    await expect(entry).toContainText('With Mia Nguyen');
});
