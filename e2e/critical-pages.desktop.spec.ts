import { test, expect } from './fixtures'
import { AdminOperationsPage } from './pages/admin-operations-page'
import { DashboardPage } from './pages/dashboard-page'
import { PublicPage } from './pages/public-page'
import { SignInPage } from './pages/sign-in-page'
import { expectNoSeriousAccessibilityViolations } from './support/accessibility'
import { requiredEnvironment, retryScopedEmail } from './support/environment'
import { deterministicScreenshotStylePath } from './support/visual'

test('@healthy home light is structured, accessible, and visually stable', async ({ page }) => {
  const publicPage = new PublicPage(page)
  await publicPage.openHome('light')
  await expect(page.getByRole('link', { name: '登录并管理文件' })).toBeVisible()
  await expectNoSeriousAccessibilityViolations(page)
  await expect(page).toHaveScreenshot('home-light.png', { fullPage: true })
})

test('@healthy home dark follows the visual contract', async ({ page }) => {
  const publicPage = new PublicPage(page)
  await publicPage.openHome('dark')
  expect(await page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true)
  await expect(page).toHaveScreenshot('home-dark.png', { fullPage: true })
})

test('@healthy sign-in is structured, accessible, and visually stable', async ({ page }) => {
  const signIn = new SignInPage(page)
  await signIn.open()
  await expect(page.getByLabel('邮箱')).toBeEditable()
  await expectNoSeriousAccessibilityViolations(page)
  await expect(page).toHaveScreenshot('sign-in-light.png', { fullPage: true })
})

test('@healthy download catalog is usable, accessible, and visually stable', async ({ page }) => {
  const publicPage = new PublicPage(page)
  await publicPage.openDownload()
  await expect(page.getByText('下载凭证仅在点击时签发，且只能使用一次。')).toBeVisible()
  await expectNoSeriousAccessibilityViolations(page)
  await expect(page).toHaveScreenshot('download-light.png', { fullPage: true })
})

test('@healthy admin overview uses real OTP and renders both dashboard surfaces', async ({ page }, testInfo) => {
  const email = retryScopedEmail(requiredEnvironment('E2E_ADMIN_EMAIL'), testInfo.retry)
  const signIn = new SignInPage(page)
  await signIn.signInWithEmailOtp({
    email,
    mailboxBaseUrl: requiredEnvironment('E2E_MAILBOX_BASE_URL'),
    mailboxToken: requiredEnvironment('E2E_MAILBOX_TOKEN'),
  })
  const dashboard = new DashboardPage(page)
  await dashboard.waitForHealthyData()
  await dashboard.selectToday()
  await expect(page.getByRole('heading', { level: 2, name: '业务分析' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: '系统健康' })).toBeVisible()
  await expect(page.getByRole('button', { name: '全部刷新' })).toBeEnabled()
  await expectNoSeriousAccessibilityViolations(page)
  await dashboard.waitForStableRendering()
  await page.addStyleTag({ path: deterministicScreenshotStylePath })
  await expect(page).toHaveScreenshot('admin-overview-dark.png', {
    fullPage: true,
    stylePath: deterministicScreenshotStylePath,
  })

  const admin = new AdminOperationsPage(page)
  await admin.openUsers(email)
  await admin.openStorage(email)
  await admin.openNotifications()
})

test('@healthy signed-in user can upload and download a file', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const email = retryScopedEmail('browser-healthy-user@example.test', testInfo.retry)
  const signIn = new SignInPage(page)
  await signIn.signInWithEmailOtp({
    email,
    mailboxBaseUrl: requiredEnvironment('E2E_MAILBOX_BASE_URL'),
    mailboxToken: requiredEnvironment('E2E_MAILBOX_TOKEN'),
    destination: /\/files$/,
  })
  await expect(page.getByRole('heading', { level: 3, name: '我的文件' })).toBeVisible()
  const fileName = `e2e-upload-${testInfo.retry}.txt`
  await page.locator('input[type="file"]').setInputFiles({
    name: fileName,
    mimeType: 'text/plain',
    buffer: Buffer.from('mywebdrive e2e upload'),
  })
  await page.getByRole('button', { name: '开始上传' }).click()
  await expect(page.getByRole('link', { name: fileName })).toBeVisible({ timeout: 30_000 })
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '下载' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe(fileName)
})

test('@healthy share link opens and accepts a password', async ({ page, context }, testInfo) => {
  test.setTimeout(90_000)
  const email = retryScopedEmail('browser-healthy-share@example.test', testInfo.retry)
  const signIn = new SignInPage(page)
  await signIn.signInWithEmailOtp({
    email,
    mailboxBaseUrl: requiredEnvironment('E2E_MAILBOX_BASE_URL'),
    mailboxToken: requiredEnvironment('E2E_MAILBOX_TOKEN'),
    destination: /\/files$/,
  })
  const fileName = `e2e-share-${testInfo.retry}.txt`
  await page.locator('input[type="file"]').setInputFiles({
    name: fileName,
    mimeType: 'text/plain',
    buffer: Buffer.from('mywebdrive e2e share'),
  })
  await page.getByRole('button', { name: '开始上传' }).click()
  await expect(page.getByRole('link', { name: fileName })).toBeVisible({ timeout: 30_000 })
  await page.getByRole('link', { name: fileName }).click()
  await page.getByLabel('可选密码').fill('share-secret')
  await page.getByRole('button', { name: '创建分享' }).click()
  const shareLink = page.getByText(/分享链接：/)
  await expect(shareLink).toBeVisible()
  const href = (await shareLink.textContent())?.replace('分享链接：', '').trim()
  expect(href).toMatch(/\/s\//)
  const sharePage = await context.newPage()
  await sharePage.goto(href ?? '')
  await sharePage.getByRole('button', { name: '下载文件' }).click()
  await expect(sharePage.getByLabel('分享密码')).toBeVisible()
  await sharePage.getByLabel('分享密码').fill('share-secret')
  const downloadPromise = sharePage.waitForEvent('download')
  await sharePage.getByRole('button', { name: '提交密码并下载' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe(fileName)
  await sharePage.close()
})
