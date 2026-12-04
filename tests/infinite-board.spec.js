const { test, expect } = require('@playwright/test');

test('infinite board: distinct node types + website metadata preview', async ({ page, isMobile }) => {
  test.skip(isMobile, '画布交互主流程仅在桌面端验证');
  await page.route('**/api/assist*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      ok: true, url: 'https://example.com/', host: 'example.com',
      title: 'Example Domain', description: 'A sample website for testing',
      image: '', favicon: 'https://example.com/favicon.ico'
    })
  }));

  await page.goto('/admin/editor.html');
  await page.selectOption('#contentFormat', 'canvas');
  await expect(page.locator('.jib-shell')).toBeVisible();

  // 便签节点（新画布默认含模板便签，验证数量 +1）
  const noteBefore = await page.locator('.jib-card-note').count();
  await page.getByRole('button', { name: '添加文字便签' }).click();
  await expect(page.locator('.jib-card-note')).toHaveCount(noteBefore + 1);
  await expect(page.locator('.jib-card-note .jib-note-body').last()).toBeVisible();

  // 待办节点 + 进度
  const todoBefore = await page.locator('.jib-card-todo').count();
  await page.getByRole('button', { name: '添加待办清单' }).click();
  await expect(page.locator('.jib-card-todo')).toHaveCount(todoBefore + 1);
  await expect(page.locator('.jib-card-todo .jib-todo-progress').last()).toBeVisible();
  await expect(page.locator('.jib-card-todo .jib-todo-count').last()).toHaveText('0/1');

  // 网站链接节点：输入网址后自动读取元数据
  await page.getByRole('button', { name: '添加网站链接' }).click();
  const dialog = page.locator('.jib-dialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('input[type="text"]').first().fill('https://example.com');
  await dialog.locator('.jib-dialog-submit').click();
  await expect(page.locator('.jib-card-link')).toHaveCount(1);
  await expect(page.locator('.jib-website-title')).toHaveText('Example Domain');
  await expect(page.locator('.jib-website-host')).toHaveText('example.com');
  await expect(page.locator('.jib-website-favicon')).toHaveAttribute('src', 'https://example.com/favicon.ico');

  // 展开 iframe 预览
  await page.locator('.jib-card-link .jib-website-btn', { hasText: '展开预览' }).click();
  await expect(page.locator('.jib-card-link .jib-website-iframe')).toHaveCount(1);
  await expect(page.locator('.jib-card-link .jib-website-iframe')).toHaveAttribute('src', 'https://example.com/');

  // 图库节点
  await page.getByRole('button', { name: '添加多图图库节点' }).click();
  await expect(page.locator('.jib-card-gallery')).toHaveCount(1);

  // 选中后创建引用节点
  await page.locator('.jib-card-note').first().click();
  await page.getByRole('button', { name: '为选中的卡片创建引用节点' }).click();
  await expect(page.locator('.jib-card-reference')).toHaveCount(1);
});

test('infinite board: link meta endpoint returns data', async ({ request }) => {
  const res = await request.get('/api/assist?do=linkmeta&url=https%3A%2F%2Fexample.com');
  expect(res.ok()).toBeTruthy();
  const data = await res.json();
  expect(data.ok).toBe(true);
  expect(data.title).toBe('Example Domain');
  expect(data.host).toBe('example.com');
});

test('infinite board: link meta endpoint blocks private IPs', async ({ request }) => {
  const res = await request.get('/api/assist?do=linkmeta&url=http%3A%2F%2F127.0.0.1%3A5858');
  const data = await res.json();
  expect(data.ok).toBe(false);
  expect(data.error).toContain('内网');
});
