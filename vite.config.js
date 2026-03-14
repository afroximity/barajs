import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api/baraj': {
        target: 'https://aski.gov.tr',
        changeOrigin: true,
        rewrite: (path) => '/tr/Default.aspx/Counter1',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Referer': 'https://aski.gov.tr/tr/Baraj.aspx',
        },
      },
      '/api/weather': {
        target: 'https://api.openweathermap.org',
        changeOrigin: true,
        rewrite: () => '/data/2.5/weather?q=Ankara,TR&units=metric&lang=tr&appid=' + (process.env.VITE_WEATHER_API_KEY || ''),
      },
    },
  },
})
