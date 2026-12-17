import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createLabState, fixtures } from '../src/lib/ml/experiment';
import {
  fitRanches,
  predictProfit,
  predictProfitability,
  crossValidate,
  assess,
} from '../src/lib/ml/ranches';
import { dollars, pct, fmt } from '../src/lib/ml/presentation';
async function open(page: Page, hash = '') {
  await page.goto(`/lab/${hash}`);
  await expect(page.locator('.ranch-interactive')).toBeEnabled();
}
async function noOverflow(page: Page) {
  expect(
    await page.evaluate(
      () =>
        Math.max(
          document.body.scrollWidth,
          document.documentElement.scrollWidth,
        ) <=
        innerWidth + 1,
    ),
  ).toBe(true);
}
async function accessible(page: Page) {
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
}
test('profit and probability sliders update real fitted predictions and chart markers', async ({
  page,
}) => {
  await open(page);
  await expect(page.locator('.learning-lab details')).toHaveCount(1);
  await expect(page.locator('.lesson-instruction')).toBeVisible();
  await expect(page.locator('.lesson-takeaway')).toBeVisible();
  const reference = createLabState();
  await expect(page.getByTestId('profit-prediction')).toHaveText(
    dollars(Math.abs(predictProfit(reference.linear, 250))),
  );
  const cattle = page.getByRole('slider', { name: /Cattle sold annually/ });
  await cattle.fill('400');
  await expect(page.getByTestId('profit-prediction')).toHaveText(
    dollars(Math.abs(predictProfit(reference.linear, 400))),
  );
  await expect(page.getByTestId('prediction-marker')).toHaveAttribute(
    'data-profit',
    String(predictProfit(reference.linear, 400)),
  );
  await expect(page.getByTestId('zero-profit')).toHaveCount(1);
  await page.getByRole('link', { name: 'Profitability', exact: true }).click();
  await expect(page.locator('.learning-lab details')).toHaveCount(1);
  await expect(page.locator('.lesson-takeaway')).toBeVisible();
  await page.getByRole('slider', { name: /Feed cost per animal/ }).fill('1300');
  await expect(page.getByTestId('profitability-prediction')).toHaveText(
    pct(predictProfitability(reference.logistic, 400, 1300)),
  );
  const cells = await page
    .getByTestId('probability-field')
    .locator('rect')
    .evaluateAll((nodes) =>
      nodes.map((n) => Number(n.getAttribute('data-probability'))),
    );
  expect(cells).toHaveLength(625);
  expect(cells.every(Number.isFinite)).toBe(true);
  await expect(page.getByTestId('prediction-marker')).toHaveAttribute(
    'data-feed',
    '1300',
  );
  await page
    .getByText('Watch the classifier learn from data', { exact: true })
    .click();
  const ranch = fixtures.development[0];
  await page.getByLabel('Inspect a development ranch').selectOption(ranch.id);
  await expect(
    page.getByRole('slider', { name: /Cattle sold annually/ }),
  ).toHaveValue(String(ranch.cattle));
  await expect(page.locator('.ranch-observation')).toContainText(
    dollars(Math.abs(ranch.profit)),
  );
  await accessible(page);
});
test('optional training uses real gradients, pauses on navigation and closing, and keeps independent histories', async ({
  page,
}) => {
  await open(page);
  await page
    .getByText(/Watch the (line|classifier) learn from data/, { exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Reset training', exact: true })
    .click();
  await expect(page.locator('.training-feedback')).toContainText('Step 0');
  await page
    .getByRole('button', { name: 'Train one step', exact: true })
    .click();
  await expect(page.locator('.training-feedback')).toContainText('Step 1');
  const value = await page.getByTestId('profit-prediction').innerText();
  await page
    .getByRole('button', { name: 'Train automatically', exact: true })
    .click();
  await expect
    .poll(async () =>
      Number(
        (await page.locator('.training-feedback').innerText()).match(
          /Step (\d+)/,
        )?.[1],
      ),
    )
    .toBeGreaterThan(1);
  await page.getByRole('button', { name: 'Use trained model' }).click();
  await page
    .getByText(/Watch the (line|classifier) learn from data/, { exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Train automatically', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('link', { name: 'Profitability', exact: true }).click();
  await page
    .getByText(/Watch the (line|classifier) learn from data/, { exact: true })
    .click();
  await expect(page.locator('.training-feedback')).toContainText('Step 0');
  await page.getByRole('link', { name: 'Predict profit', exact: true }).click();
  await page
    .getByText(/Watch the (line|classifier) learn from data/, { exact: true })
    .click();
  await expect(page.locator('.training-feedback')).not.toContainText(
    'Step 200',
  );
  expect(await page.getByTestId('profit-prediction').innerText()).not.toBe(
    value,
  );
});
test('five completed checks show every score, pooled accuracy, and a separate test without locking exploration', async ({
  page,
}) => {
  await open(page, '#evaluation');
  await expect(page.locator('.learning-lab details')).toHaveCount(1);
  await expect(page.getByRole('button', { name: /Test on 18/ })).toHaveCount(0);
  await expect(page.locator('.folds button')).toHaveCount(0);
  await expect(page.locator('.ranch-split [data-ranch]')).toHaveCount(90);
  await page
    .getByRole('button', { name: 'Run five validation checks', exact: true })
    .click();
  await expect(page.getByRole('button', { name: /Round 1/ })).toBeFocused();
  const cv = crossValidate(fixtures.development);
  await expect(page.getByTestId('validation-pooled')).toContainText(
    `${cv.pooled.correct} of 72`,
  );
  await expect(page.getByTestId('validation-pooled')).toContainText(
    `${pct(cv.pooled.accuracy)} accuracy`,
  );
  await expect(page.getByTestId('fold-score')).toHaveText(
    cv.folds.map((f) => pct(f.metrics.accuracy)),
  );
  const headline = await page.getByTestId('validation-pooled').innerText();
  for (let i = 0; i < 5; i++) {
    await page
      .getByRole('button', { name: new RegExp(`Round ${i + 1}`) })
      .click();
    const m = cv.folds[i].metrics;
    const ids = (role: string) =>
      page
        .locator(`.validation-board [data-role="${role}"] [data-ranch]`)
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute('data-ranch')).sort(),
        );
    expect(await ids('Train')).toEqual([...cv.folds[i].trainingIds].sort());
    expect(await ids('Check')).toEqual([...cv.folds[i].validationIds].sort());
    expect(await ids('Reserved')).toEqual(
      fixtures.test.map((r) => r.id).sort(),
    );
    await expect(
      page.locator('.validation-board [data-outcome=Incorrect]'),
    ).toHaveCount(m.count - m.correct);

    await expect(page.getByTestId('fold-result')).toContainText(
      `Round ${i + 1}: ${m.correct} of ${m.count} correct · ${pct(m.accuracy)}`,
    );
    await expect(page.getByTestId('validation-pooled')).toHaveText(headline);
    await expect(page.getByTestId('fold-score')).toHaveText(
      cv.folds.map((f) => pct(f.metrics.accuracy)),
    );
  }
  await page.getByText('Explore evaluation details', { exact: true }).click();
  await expect(page.getByTestId('validation-mean')).toHaveText(
    pct(cv.meanAccuracy),
  );
  await page
    .getByRole('button', { name: 'Test on 18 untouched ranches', exact: true })
    .click();
  const final = assess(
    fitRanches(fixtures.development, 'logistic'),
    fixtures.test,
  ).metrics;
  await expect(page.getByTestId('final-result')).toContainText(
    `${final.correct} of 18 correct`,
  );
  await expect(page.getByTestId('final-result')).toContainText(
    pct(final.accuracy),
  );
  await expect(page.getByRole('button', { name: /Test on 18/ })).toBeDisabled();
  await expect(page.locator('[data-role=Test] [data-ranch]')).toHaveCount(18);
  await expect(
    page.locator('[data-role=Test] [data-outcome=Incorrect]'),
  ).toHaveCount(18 - final.correct);
  const savedFinal = await page.getByTestId('final-result').innerText();
  for (const label of ['Predict profit', 'Profitability']) {
    await page.getByRole('link', { name: label, exact: true }).click();
    await page
      .getByText(/Watch the (line|classifier) learn from data/, { exact: true })
      .click();
    await page
      .getByRole('button', { name: 'Reset training', exact: true })
      .click();
    await page
      .getByRole('button', { name: 'Train one step', exact: true })
      .click();
    await expect(page.locator('.training-feedback')).toContainText('Step 1');
  }
  await page
    .getByRole('link', { name: 'Test predictions', exact: true })
    .click();
  await expect(page.getByTestId('final-result')).toHaveText(savedFinal);
  await expect(page.getByTestId('validation-pooled')).toHaveText(headline);
  await page
    .getByRole('button', { name: 'Reset validation exercise', exact: true })
    .click();
  await expect(page.getByTestId('final-result')).toHaveCount(0);
  await expect(page.getByTestId('validation-pooled')).toHaveCount(0);
  await expect(
    page.getByRole('button', {
      name: 'Run five validation checks',
      exact: true,
    }),
  ).toBeFocused();
  await expect(page.getByRole('button', { name: /Test on 18/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Profitability', exact: true }).click();
  await page
    .getByText('Watch the classifier learn from data', { exact: true })
    .click();
  await expect(page.locator('.training-feedback')).toContainText('Step 1');
  await accessible(page);
});
test('keyboard controls, deep links and browser history expose all three lessons', async ({
  page,
}) => {
  await open(page, '#logistic-regression');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(
    'Will this ranch make a profit?',
  );
  const slider = page.getByRole('slider', { name: /Cattle sold annually/ });
  await slider.focus();
  await slider.press('ArrowRight');
  await expect(slider).toHaveValue('251');
  const before = await page.getByTestId('profitability-prediction').innerText();
  await slider.press('End');
  await expect(slider).toHaveValue('500');
  expect(
    await page.getByTestId('profitability-prediction').innerText(),
  ).not.toBe(before);
  await page
    .getByRole('link', { name: 'Test predictions', exact: true })
    .click();
  await expect(page).toHaveURL(/#evaluation$/);
  await page.goBack();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(
    'Will this ranch make a profit?',
  );
  await page.goForward();
  await expect(
    page.getByRole('button', {
      name: 'Run five validation checks',
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Run five validation checks', exact: true })
    .click();
  const fold = page.getByRole('button', { name: /Round 3/ });
  await fold.focus();
  await fold.press('Enter');
  await expect(fold).toHaveAttribute('aria-pressed', 'true');
  expect(await fold.evaluate((e) => getComputedStyle(e).outlineStyle)).not.toBe(
    'none',
  );
});
test('all lessons and expanded details reflow at seven widths and enlarged text', async ({
  page,
}) => {
  await open(page);
  for (const width of [320, 390, 430, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const [i, label] of [
      'Predict profit',
      'Profitability',
      'Test predictions',
    ].entries()) {
      await page.getByRole('link', { name: label, exact: true }).click();
      if (i < 2) {
        const slider = page.getByRole('slider', {
          name: /Cattle sold annually/,
        });
        if (width <= 430) {
          await page.evaluate(() => scrollTo(0, 0));
          expect((await slider.boundingBox())!.y).toBeLessThan(700);
        }
        await page
          .getByText(/Watch the (line|classifier) learn from data/, {
            exact: true,
          })
          .click();
        const labels = await page
          .locator('.ranch-plot svg text')
          .evaluateAll((nodes) =>
            nodes.map((e) => {
              const svg = e.closest('svg')!;
              return (
                (parseFloat(getComputedStyle(e).fontSize) *
                  svg.getBoundingClientRect().width) /
                640
              );
            }),
          );
        expect(labels.every((size) => size >= 12)).toBe(true);
      } else {
        await open(page, '#evaluation');
        await page.reload();
        await expect(page.locator('.ranch-interactive')).toBeEnabled();
        await page
          .getByRole('button', {
            name: 'Run five validation checks',
            exact: true,
          })
          .click();
        await page
          .getByText('Explore evaluation details', { exact: true })
          .click();
        for (const button of await page.locator('.folds button').all()) {
          const box = (await button.boundingBox())!;
          expect(box.width).toBeGreaterThanOrEqual(44);
          expect(box.height).toBeGreaterThanOrEqual(44);
        }
      }
      await noOverflow(page);
    }
  }
  for (const textWidth of [320, 640]) {
    await page.setViewportSize({ width: textWidth, height: 1000 });
    for (const label of [
      'Predict profit',
      'Profitability',
      'Test predictions',
    ]) {
      await page.getByRole('link', { name: label, exact: true }).click();
      await page.locator('.learning-lab').evaluate((lab) => {
        const nodes = [...lab.querySelectorAll<HTMLElement>('*')].filter((e) =>
          [...e.childNodes].some(
            (n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim(),
          ),
        );
        const sizes = nodes.map((e) =>
          parseFloat(getComputedStyle(e).fontSize),
        );
        nodes.forEach((e, i) => {
          e.style.fontSize = `${sizes[i] * 2}px`;
        });
      });
      await noOverflow(page);
      // Navigation remains shared across lessons; remove enlargement before the next pass.
      await page
        .locator('.learning-lab [style]')
        .evaluateAll((nodes) =>
          nodes.forEach((e) =>
            (e as HTMLElement).style.removeProperty('font-size'),
          ),
        );
    }
  }
  await accessible(page);
});
test('readable numeric training state and privacy framing remain quiet and coherent', async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await page
    .getByText(/Watch the (line|classifier) learn from data/, { exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Train automatically', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.loss-values dd').last()).toHaveText(
    fmt(createLabState().linear.history[0].loss),
  );
  await page
    .getByRole('button', { name: 'Train automatically', exact: true })
    .click();
  await expect(page.locator('.training-feedback')).toHaveAttribute(
    'aria-live',
    'off',
  );
  await page
    .getByRole('button', { name: 'Pause training', exact: true })
    .click();
  await expect(page.locator('.training-feedback')).toHaveAttribute(
    'aria-live',
    'polite',
  );
  await expect(page.locator('.learning-lab > .section-footnote')).toContainText(
    'Explore synthetic ranch data',
  );
  await info.attach('Ranch prediction lesson', {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  });
});

test('typed scenarios compare against a stable baseline and reset independently of training', async ({
  page,
}) => {
  await open(page);
  const sales = page.getByRole('spinbutton', { name: /Cattle sold/ });
  await sales.fill('400');
  await expect(page.locator('.scenario-delta')).toContainText('$47,071 higher');
  await expect(page.getByTestId('baseline-marker')).toBeVisible();
  await page.getByRole('link', { name: 'Profitability', exact: true }).click();
  await expect(sales).toHaveValue('400');
  const feed = page.getByRole('spinbutton', { name: /Feed cost/ });
  await feed.fill('1300');
  await expect(page.locator('.scenario-delta')).toContainText(
    '76.8 percentage points lower',
  );
  await page.getByRole('button', { name: 'Reset inputs' }).click();
  await expect(feed).toHaveValue('800');
  await expect(page.getByTestId('profitability-prediction')).toHaveText(
    '92.2%',
  );
});

test('both training plots and loss curves change from zero while the fitted predictions remain available', async ({
  page,
}) => {
  await open(page);
  for (const classifier of [false, true]) {
    if (classifier)
      await page
        .getByRole('link', { name: 'Profitability', exact: true })
        .click();
    const result = page.getByTestId(
      classifier ? 'profitability-prediction' : 'profit-prediction',
    );
    const fitted = await result.innerText();
    await page.getByText(/Watch the (line|classifier) learn from data/).click();
    await expect(page.locator('.training-feedback')).toContainText('Step 0 ');
    const plot = classifier
      ? page.getByTestId('probability-field').locator('rect').first()
      : page.getByTestId('prediction-line');
    const attr = classifier ? 'fill' : 'y2';
    const before = await plot.getAttribute(attr);
    const curve = page.locator('.loss-history polyline');
    const points = await curve.getAttribute('points');
    await page.getByRole('button', { name: 'Train automatically' }).click();
    await expect(plot).not.toHaveAttribute(attr, before!);
    await expect(curve).not.toHaveAttribute('points', points!);
    if (classifier)
      await expect(page.getByTestId('decision-boundary')).toBeVisible();
    await page.getByRole('button', { name: 'Pause training' }).click();
    await page.getByRole('button', { name: 'Use trained model' }).click();
    await expect(result).toHaveText(fitted);
  }
});

test('validation playback rotates the held-out group and can pause and replay', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install();
  await open(page, '#evaluation');
  await page
    .getByRole('button', { name: 'Run five validation checks' })
    .click();
  await page.getByRole('button', { name: 'Pause rounds' }).click();
  await page.clock.fastForward(4000);
  await expect(page.locator('[data-role=Check]')).toContainText('Group 1');
  await page.getByRole('button', { name: 'Play rounds' }).click();
  for (let i = 2; i <= 5; i++) {
    await page.clock.fastForward(3100);
    await expect(page.locator('[data-role=Check]')).toContainText('Group ' + i);
  }
  await page.getByRole('button', { name: 'Replay rounds' }).click();
  await expect(page.locator('[data-role=Check]')).toContainText('Group 1');
});

test('ranch inspector pauses playback, explains the current fit and protects test outcomes', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, '#evaluation');
  const dialog = page.getByRole('dialog');
  const reserved = page.locator('[data-role=Reserved] button').first();
  await reserved.click();
  await expect(dialog).toContainText('Run the final test');
  await expect(dialog.getByTestId('ranch-probability')).toHaveCount(0);
  const close = async () => {
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toHaveCount(0);
  };
  await close();
  await page
    .getByRole('button', { name: 'Run five validation checks' })
    .click();
  const cv = crossValidate(fixtures.development);
  const miss = cv.folds[0].predictions.find(
    (p) => Number(p.probability >= 0.5) !== p.actual,
  )!;
  const ranch = fixtures.development.find((r) => r.id === miss.id)!;
  const cell = page.locator('[data-ranch="' + miss.id + '"]');
  await cell.click();
  await expect(dialog).toContainText('Held out');
  await expect(dialog).toContainText('Missed');
  await expect(dialog).toContainText(dollars(ranch.profit));
  await expect(dialog).toContainText(dollars(ranch.feed));
  await expect(dialog).toContainText(String(ranch.cattle));
  await expect(dialog.getByTestId('ranch-probability')).toHaveText(
    pct(miss.probability),
  );
  await accessible(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Play rounds' })).toBeVisible();
  await page.getByRole('button', { name: /Round 2/ }).click();
  await cell.click();
  await expect(dialog).toContainText('helped train');
  await expect(dialog.getByTestId('ranch-probability')).toHaveText(
    pct(predictProfitability(cv.folds[1], ranch.cattle, ranch.feed)),
  );
  await close();
  await page.getByRole('button', { name: /Test on 18/ }).click();
  await page.locator('[data-role=Test] button').first().click();
  const first = [...fixtures.test].sort((a, b) => a.id.localeCompare(b.id))[0];
  await expect(dialog).toContainText(dollars(first.profit));
  await expect(dialog.getByTestId('ranch-probability')).toHaveText(
    pct(
      predictProfitability(
        fitRanches(fixtures.development, 'logistic'),
        first.cattle,
        first.feed,
      ),
    ),
  );
  await close();
});

test('baseline and explicit training reset confirm their changes', async ({
  page,
}) => {
  await open(page);
  await page.getByRole('button', { name: 'Set baseline' }).click();
  await expect(page.locator('#site-toast')).toHaveText(
    'Baseline set for this lesson',
  );
  await page.locator('.lesson-toggle').click();
  await page.getByRole('button', { name: 'Train one step' }).click();
  await page.getByRole('button', { name: 'Reset training' }).click();
  await expect(page.locator('#site-toast')).toHaveText(
    'Training reset to step 0',
  );
  await expect(page.locator('.training-feedback')).toContainText('Step 0 of');
});
