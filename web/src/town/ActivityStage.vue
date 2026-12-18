<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { DirectionalLight, HemisphereLight, OrthographicCamera, Scene, WebGLRenderer } from 'three'
import { dispose } from './atmosphere'
import { makeActivity, type Activity } from './activityModels'

const props = defineProps<Activity>()
const canvas = ref<HTMLCanvasElement>()
const unavailable = ref(false)
let release: (() => void) | undefined

onMounted(() => {
  const view = canvas.value!
  let renderer: WebGLRenderer
  try {
    renderer = new WebGLRenderer({canvas:view, alpha:true, antialias:true, powerPreference:'low-power'})
  } catch {
    // All controls and status cues remain available in the parent game.
    unavailable.value = true
    return
  }
  const scene = new Scene()
  const sun = new DirectionalLight(0xffefd0, 2.3)
  sun.position.set(-4, 6, 4)
  const rim = new DirectionalLight(0xc8eeff, 2.1)
  rim.position.set(3, 3, -4)
  scene.add(sun, rim, new HemisphereLight(0xf1fbff, 0xffc7ba, 1.65))
  const camera = new OrthographicCamera(-4, 4, 2, -2, .1, 60)
  camera.position.set(0, 3.1, 12)
  camera.lookAt(0, .16, 0)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const slow = navigator.hardwareConcurrency <= 4
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, slow ? 1 : 1.6))
  let model = makeActivity(props.game)
  scene.add(model.root)
  let frame = 0, last = 0, time = 0, visible = true, width = 0
  function request() {
    if (!frame && width && visible && !document.hidden && !unavailable.value) {
      frame = requestAnimationFrame(render)
    }
  }
  function render(now:number) {
    frame = 0
    if (!visible || document.hidden || unavailable.value || !width) return
    const animate = !props.paused && !reduced.matches
    if (animate && last && now - last < (slow ? 50 : 1000 / 30) - 1) {
      request()
      return
    }
    const dt = last ? Math.min((now - last) / 1000, .08) : 0
    last = now
    if (animate) time += dt
    model.update(props, time, animate ? dt : 0, reduced.matches)
    renderer.render(scene, camera)
    if (animate) request()
  }
  function resize() {
    const h = view.clientHeight
    width = view.clientWidth
    if (!width || !h) return
    const aspect = width / h
    camera.top = Math.max(1.95, 3.7 / aspect)
    camera.bottom = -camera.top
    camera.right = camera.top * aspect
    camera.left = -camera.right
    camera.updateProjectionMatrix()
    renderer.setSize(width, h, false)
    request()
  }
  const size = new ResizeObserver(resize)
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    request()
  })
  size.observe(view)
  intersection.observe(view)
  resize()
  // Track array edits too. With reduced motion we render only on state changes.
  watch(() => props.game, game => {
    dispose(model.root)
    model = makeActivity(game)
    scene.add(model.root)
    request()
  })
  watch(props, request, {deep:true})
  reduced.addEventListener('change', request)
  document.addEventListener('visibilitychange', request)
  function lost() { unavailable.value = true }
  view.addEventListener('webglcontextlost', lost)
  release = () => {
    cancelAnimationFrame(frame)
    size.disconnect()
    intersection.disconnect()
    reduced.removeEventListener('change', request)
    document.removeEventListener('visibilitychange', request)
    view.removeEventListener('webglcontextlost', lost)
    dispose(scene)
    renderer.dispose()
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss()
  }
})
onBeforeUnmount(() => release?.())
</script>

<template>
  <canvas v-show="!unavailable" ref="canvas" class="activity-stage" aria-hidden="true" />
</template>

<style scoped>
.activity-stage {
  display:block;
  width:100%;
  min-width:0;
  height:clamp(120px, 21dvh, 165px);
  border-radius:18px;
  pointer-events:none;
  background:radial-gradient(ellipse at 50% 76%, #295774, #0d253f 78%);
}
</style>
