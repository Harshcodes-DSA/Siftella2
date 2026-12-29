import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL:'http://127.0.0.1:1421',
    launchOptions: { executablePath:process.env.CHROMIUM_PATH },
    permissions:['clipboard-read','clipboard-write'],
  },
  webServer: {
    command:'npm exec -- vite preview --host 127.0.0.1 --port 1421 --strictPort',
    url:'http://127.0.0.1:1421',
  },
})
