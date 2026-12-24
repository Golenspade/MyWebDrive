import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import test from 'node:test'

const root = new URL('../', import.meta.url)
const read = (path) => readFile(new URL(path, root), 'utf8')
const execFileAsync = promisify(execFile)

test('CI joins quality, Chromium and image builds before smoke and publication', async () => {
  const workflow = await read('.github/workflows/ci.yml')
  const install = workflow.indexOf('name: Install locked dependencies')
  const migration = workflow.indexOf('name: Apply Core migrations')
  const chromium = workflow.indexOf('launch_check chromium pnpm exec playwright install')
  const quality = workflow.indexOf('name: Workspace quality gate')
  const build = workflow.indexOf('launch_check core docker build')
  const join = workflow.indexOf('wait_checks')
  const smoke = workflow.indexOf('name: Full Core smoke and browser gate')
  const publish = workflow.indexOf('name: Publish immutable images')
  assert(install >= 0 && install < migration && migration < quality)
  assert(quality < chromium && chromium < join)
  assert(quality < build && build < join && join < smoke && smoke < publish)
  assert.match(workflow.slice(quality, join), /launch_check quality pnpm run quality/)
  assert.equal(workflow.slice(quality, join).match(/launch_check [a-z-]+ docker build/g)?.length, 7)
  assert.match(workflow.slice(quality, join), /source scripts\/parallel-checks\.sh/)
  const smokeScript = await read('scripts/smoke-core-e2e.sh')
  assert.match(smokeScript, /id -u[\s\S]*done < <\(smoke_required_images\)/)
  assert.match(workflow, /CORE_DATABASE_URL: postgresql:\/\/postgres:postgres@127\.0\.0\.1:5432\/mywebdrive_core_test\?schema=public/)
  assert.match(workflow.slice(migration, quality), /run: pnpm --filter core-api exec prisma migrate deploy/)
  assert.match(workflow, /SMOKE_REUSE_IMAGES:\s*["']?1/)
  assert.match(workflow, /SMOKE_BROWSER_GATE:\s*["']?1/)
  assert.doesNotMatch(workflow.slice(0, smoke), /docker push/)
})

test('dual-branch CI validates develop but publishes only main', async () => {
  const workflow = await read('.github/workflows/ci.yml')
  assert.match(workflow, /push:\s*\n\s*branches: \[main, develop\]/)
  assert.match(workflow, /pull_request:\s*\n\s*branches: \[main, develop\]/)

  const publishStart = workflow.indexOf('name: Publish immutable images')
  assert(publishStart >= 0)
  const publishStep = workflow.slice(publishStart)
  assert.match(publishStep, /github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'/)
  assert.doesNotMatch(publishStep, /refs\/heads\/develop/)

  const dependabot = await read('.github/dependabot.yml')
  const updateEntries = dependabot.match(/package-ecosystem:/g) ?? []
  const developTargets = dependabot.match(/target-branch: "?develop"?/g) ?? []
  assert.equal(developTargets.length, updateEntries.length)
})

test('Playwright is Chromium-only, deterministic, and never records credentials', async () => {
  const config = await read('playwright.config.ts')
  assert.match(config, /width:\s*1440,\s*height:\s*900/)
  assert.match(config, /width:\s*390,\s*height:\s*844/)
  assert.match(config, /forbidOnly:\s*!!process\.env\.CI/)
  assert.match(config, /trace:\s*'off'/)
  assert.match(config, /video:\s*'off'/)
  assert.match(config, /screenshot:\s*'off'/)
  assert.doesNotMatch(config, /firefox|webkit/i)
  assert.match(config, /\['json',\s*\{\s*outputFile:/)
  assert.doesNotMatch(config, /\['html'/)

  const files = [
    'e2e/fixtures.ts',
    'e2e/pages/public-page.ts',
    'e2e/pages/sign-in-page.ts',
    'e2e/pages/dashboard-page.ts',
    'e2e/critical-pages.desktop.spec.ts',
    'e2e/critical-pages.mobile.spec.ts',
    'e2e/dashboard-degraded.desktop.spec.ts',
  ]
  for (const file of files) {
    const source = await read(file)
    assert.doesNotMatch(source, /waitForTimeout\s*\(|\.first\s*\(|\.nth\s*\(/, file)
  }

  const dashboardPage = await read('e2e/pages/dashboard-page.ts')
  assert.doesNotMatch(dashboardPage, /dynamicVisualStyle/)
  const desktop = await read('e2e/critical-pages.desktop.spec.ts')
  assert.match(desktop, /stylePath:\s*deterministicScreenshotStylePath/)
  assert.match(desktop, /addStyleTag\(\{\s*path:\s*deterministicScreenshotStylePath\s*\}\)/)
  assert.doesNotMatch(desktop, /\bstyle:/)
  const deterministicCss = await read('e2e/styles/deterministic-screenshot.css')
  assert.match(deterministicCss, /\[data-visual-dynamic\][^{]*\{[^}]*visibility:\s*hidden\s*!important/)
})

test('root typecheck includes Playwright config, specs, page objects, and fixtures', async () => {
  const packageJson = JSON.parse(await read('package.json'))
  assert.equal(packageJson.devDependencies['@types/node'], '22.18.6')
  assert.equal(packageJson.scripts['typecheck:e2e'], 'tsc -p tsconfig.e2e.json --noEmit --pretty false')
  assert.match(packageJson.scripts.typecheck, /pnpm run typecheck:e2e/)
  const tsconfig = JSON.parse(await read('tsconfig.e2e.json'))
  assert.deepEqual(tsconfig.include, ['playwright.config.ts', 'e2e/**/*.ts'])
  const optionContract = await read('e2e/support/playwright-options.contract.ts')
  assert.match(optionContract, /@ts-expect-error Playwright 1\.61\.1 does not support style/)
  assert.match(optionContract, /stylePath:/)
})

test('active frontend uses the Vite+ toolchain and repository format rules', async () => {
  const frontendPackage = JSON.parse(await read('frontend/web/package.json'))
  const viteConfig = await read('frontend/web/vite.config.ts')

  assert.equal(frontendPackage.scripts.lint, 'vp lint')
  assert.equal(frontendPackage.scripts.test, 'vp test')
  assert.equal(frontendPackage.scripts.build, 'vp build')
  assert.equal(frontendPackage.devDependencies['vite-plus'], '1.11.1')
  assert.equal(frontendPackage.engines.node, '^22.18.0 || ^24.11.0 || >=26.0.0')
  assert.equal(frontendPackage.dependencies['@geist-ui/core'], undefined)
  assert.equal(frontendPackage.dependencies['@vercel/geistcn'], undefined)
  assert.match(viteConfig, /singleQuote:\s*true/)
  assert.match(viteConfig, /semi:\s*false/)
})

test('release gate persists structured report, cleanup, and entrypoint contracts', async () => {
  const packageJson = JSON.parse(await read('package.json'))
  assert.match(packageJson.scripts['test:release-gate'], /smoke-core-artifacts\.test\.sh/)
  const smoke = await read('scripts/smoke-core-e2e.sh')
  assert.match(smoke, /source .*smoke-core-artifacts\.sh/)
  assert.match(smoke, /trap - EXIT INT TERM ERR/)
  const mode = await read('scripts/smoke-core-mode.sh')
  assert.match(mode, /--entrypoint sh/)
  assert.match(mode, /--entrypoint corepack/)
})

test('visual authority contains the seven required Linux Chromium baselines', async () => {
  const snapshots = (await readdir(new URL('../e2e/snapshots/', import.meta.url))).sort()
  assert.deepEqual(snapshots, [
    'admin-overview-dark-chromium-desktop-linux.png',
    'download-light-chromium-desktop-linux.png',
    'home-dark-chromium-desktop-linux.png',
    'home-light-chromium-desktop-linux.png',
    'home-mobile-chromium-mobile-linux.png',
    'sign-in-light-chromium-desktop-linux.png',
    'sign-in-mobile-chromium-mobile-linux.png',
  ])
})

test('browser documentation requires explicit Linux snapshot updates', async () => {
  const docs = await read('docs/manage-services.md')
  assert.match(docs, /Committed snapshots .* are Linux-authoritative/)
  assert.match(docs, /SMOKE_UPDATE_SNAPSHOTS=1/)
  assert.match(docs, /Do not generate authoritative snapshots on macOS/)
  assert.match(docs, /SMOKE_ALLOW_HOST_SNAPSHOTS/)
  assert.match(docs, /temporary/)
  assert.match(docs, /When a Linux development machine exists/)
})

test('smoke runs healthy browser checks before Prometheus degradation and degraded checks before recovery', async () => {
  const smoke = await read('scripts/smoke-core-e2e.sh')
  const health = await read('scripts/smoke-core-health.sh')
  assert.match(health, /value\.availability !== expected/)
  assert.match(smoke, /smoke_wait_for_exact_availability available/)
  assert.match(smoke, /core smoke browser command: playwright test --grep/)
  assert.match(smoke, /--env COREPACK_HOME=\/smoke-output\/corepack/)
  const healthy = smoke.indexOf('run_browser_gate healthy')
  const stop = smoke.indexOf('compose stop prometheus')
  const degraded = smoke.indexOf('run_browser_gate prometheus-down')
  const recovery = smoke.indexOf('compose up -d --wait --no-deps prometheus', degraded)
  const recovered = smoke.indexOf('System Health did not recover to available', recovery)
  assert(healthy >= 0 && healthy < stop && stop < degraded && degraded < recovery && recovery < recovered)
  assert.doesNotMatch(smoke, /\["available","partial"\]\.includes/)
})

test('Redis and MinIO recovery wait for running storage services without re-up fail-fast', async () => {
  const smoke = await read('scripts/smoke-core-e2e.sh')
  const postgresStop = smoke.indexOf('compose stop postgres')
  const redisStop = smoke.indexOf('compose stop redis', postgresStop)
  const minioStop = smoke.indexOf('compose stop minio', redisStop)
  const recoveryEnd = smoke.indexOf('compose logs --no-color', minioStop)
  assert(postgresStop >= 0 && postgresStop < redisStop && redisStop < minioStop && minioStop < recoveryEnd)

  const initialWorkerReady = smoke.indexOf('wait_ready_status storage-worker http://127.0.0.1:7085/ready 200')
  const identityCapture = smoke.indexOf(
    'STORAGE_WORKER_IDENTITY=$(smoke_capture_container_identity storage-worker)',
    initialWorkerReady,
  )
  assert(initialWorkerReady >= 0 && initialWorkerReady < identityCapture && identityCapture < postgresStop)

  const postgresRecovery = smoke.slice(postgresStop, redisStop)
  assert.match(postgresRecovery, /compose start postgres[\s\S]*compose up -d --wait --no-deps postgres[\s\S]*compose up -d --wait --no-deps core-api/)

  const redisRecovery = smoke.slice(redisStop, minioStop)
  const redisStart = redisRecovery.indexOf('compose start redis')
  const redisWorkerUnavailable = redisRecovery.indexOf('wait_ready_status storage-worker http://127.0.0.1:7085/ready 503')
  const redisHealthy = redisRecovery.indexOf('compose up -d --wait --no-deps redis', redisStart)
  const redisCoreReady = redisRecovery.indexOf('wait_ready_status core-api http://127.0.0.1:8080/ready 200', redisHealthy)
  const redisStorageReady = redisRecovery.indexOf('wait_ready_status storage-api http://127.0.0.1:7084/ready 200', redisCoreReady)
  const redisWorkerReady = redisRecovery.indexOf('wait_ready_status storage-worker http://127.0.0.1:7085/ready 200', redisStorageReady)
  const redisIdentityCheck = redisRecovery.indexOf(
    'smoke_assert_container_identity_unchanged storage-worker "$STORAGE_WORKER_IDENTITY"',
    redisWorkerReady,
  )
  assert(redisWorkerUnavailable >= 0 && redisWorkerUnavailable < redisStart)
  assert(redisStart < redisHealthy && redisHealthy < redisCoreReady)
  assert(redisCoreReady < redisStorageReady && redisStorageReady < redisWorkerReady)
  assert(redisWorkerReady < redisIdentityCheck)
  assert.doesNotMatch(redisRecovery, /compose up[^\n]*(?:core-api|storage-api|storage-worker)/)

  const minioRecovery = smoke.slice(minioStop, recoveryEnd)
  const minioStart = minioRecovery.indexOf('compose start minio')
  const minioWorkerUnavailable = minioRecovery.indexOf('wait_ready_status storage-worker http://127.0.0.1:7085/ready 503')
  const minioHealthy = minioRecovery.indexOf('compose up -d --wait --no-deps minio', minioStart)
  const minioInit = minioRecovery.indexOf('compose run --rm --no-deps minio-init', minioHealthy)
  const minioStorageReady = minioRecovery.indexOf('wait_ready_status storage-api http://127.0.0.1:7084/ready 200', minioInit)
  const minioWorkerReady = minioRecovery.indexOf('wait_ready_status storage-worker http://127.0.0.1:7085/ready 200', minioStorageReady)
  const minioIdentityCheck = minioRecovery.indexOf(
    'smoke_assert_container_identity_unchanged storage-worker "$STORAGE_WORKER_IDENTITY"',
    minioWorkerReady,
  )
  assert(minioWorkerUnavailable >= 0 && minioWorkerUnavailable < minioStart)
  assert(minioStart < minioHealthy && minioHealthy < minioInit)
  assert(minioInit < minioStorageReady && minioStorageReady < minioWorkerReady)
  assert(minioWorkerReady < minioIdentityCheck)
  assert.doesNotMatch(minioRecovery, /compose up[^\n]*(?:core-api|storage-api|storage-worker)/)
  assert.doesNotMatch(`${redisRecovery}\n${minioRecovery}`, /compose restart[^\n]*storage-worker/)
})

test('private download analytics reconciles before the intentional Core outage', async () => {
  const smoke = await read('scripts/smoke-core-e2e.sh')
  const privateDownload = smoke.indexOf("fail 'private download bytes mismatch'")
  const privateAnalytics = smoke.indexOf(
    'smoke_wait_for_exact_business_activity 1 "$SIZE_BYTES" 1 "$SIZE_BYTES"',
    privateDownload,
  )
  const coreStop = smoke.indexOf('compose stop core-api', privateDownload)
  assert(privateDownload >= 0 && privateDownload < privateAnalytics && privateAnalytics < coreStop)

  const finalAnalytics = smoke.slice(coreStop)
  assert.match(finalAnalytics, /smoke_wait_for_exact_business_activity 1 "\$SIZE_BYTES" 3/)
})

test('smoke Analytics Worker stop uses the settled download baseline after browser downloads', async () => {
  const smoke = await read('scripts/smoke-core-e2e.sh')
  const recovered = smoke.indexOf("fail 'System Health did not recover to available'")
  const stopWorker = smoke.indexOf('compose stop analytics-worker', recovered)
  const unknown = smoke.indexOf("fail 'unknown download did not degrade Dashboard coverage and telemetry'", stopWorker)
  assert(recovered >= 0 && recovered < stopWorker && stopWorker < unknown)

  const settle = smoke.slice(recovered, stopWorker)
  assert.match(settle, /business-before-worker-stop\.json/)
  assert.match(settle, /baseline_downloads=/)
  assert.match(settle, /Business Analytics downloads did not settle before Analytics Worker stop/)

  const workerChecks = smoke.slice(stopWorker, unknown)
  assert.match(workerChecks, /activity\.downloads\.count\) == "\$baseline_downloads"/)
  assert.match(workerChecks, /activity\.downloads\.count\) == "\$expected_drained_downloads"/)
  assert.doesNotMatch(workerChecks, /activity\.downloads\.count\) == 3 /)
  assert.doesNotMatch(workerChecks, /activity\.downloads\.count\) == 4 /)
})

test('failure artifact workflow passes the directory directly to the real package script', async () => {
  const workflow = await read('.github/workflows/ci.yml')
  const artifactStep = workflow.slice(
    workflow.indexOf('name: Verify sanitized failure artifacts'),
    workflow.indexOf('name: Upload sanitized failure artifacts'),
  )
  assert.match(artifactStep, /pnpm run verify:smoke-artifacts "\$SMOKE_ARTIFACT_DIR"/)
  assert.doesNotMatch(artifactStep, /verify:smoke-artifacts\s+--/)

  const artifactDirectory = await mkdtemp(join(tmpdir(), 'mywebdrive-safe-smoke-artifacts-'))
  try {
    const { stdout } = await execFileAsync(
      'pnpm',
      ['run', 'verify:smoke-artifacts', artifactDirectory],
      { cwd: new URL('../', import.meta.url) },
    )
    assert.match(stdout, /smoke artifacts: safe/)
  } finally {
    await rm(artifactDirectory, { recursive: true, force: true })
  }
})

test('snapshot update documentation requires verified Linux container provenance', async () => {
  const docs = await read('docs/manage-services.md')
  assert.match(docs, /exactly `1`/)
  assert.match(docs, /actual Linux platform/)
  assert.match(docs, /Playwright `1\.61\.1`/)
  assert.match(docs, /launch Chromium/)
  assert.match(docs, /project name.*not.*provenance/i)
  assert.match(docs, /SMOKE_ALLOW_HOST_SNAPSHOTS/)
  const mode = await read('scripts/smoke-core-mode.sh')
  assert.match(mode, /process\.platform/)
  assert.match(mode, /@playwright\/test\/package\.json.*1\.61\.1/s)
  assert.match(mode, /chromium\.launch/)
  assert.match(mode, /SMOKE_ALLOW_HOST_SNAPSHOTS must be 0 or 1/)
})

test('smoke MinIO mirrors use the exact release manifests', async () => {
  const compose = await read('infrastructure/alicloud/docker-compose.core.yml')
  const smoke = await read('scripts/smoke-core-e2e.sh')
  for (const service of ['minio', 'minio-init']) {
    const image = new RegExp(`^  ${service}:\n(?:    healthcheck: [^\n]+\n)?    image: [^\n]+@(sha256:[a-f0-9]{64})$`, 'm')
    const digest = compose.match(image)?.[1]
    assert.ok(digest, service)
    assert.equal(smoke.match(image)?.[1], digest, service)
  }
})
