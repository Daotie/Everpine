import { createApp } from 'vue'
import App from './App.vue'
import { initPwa } from './pwa'
import './style.css'
import './winter-motion.css'
import './controls.css'
import './mail.css'
import './real-layout.css'

import './design.css'
import './interactions.css'

initPwa()
createApp(App).mount('#app')
