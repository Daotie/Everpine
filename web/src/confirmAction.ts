import './confirmAction.css'

let current: HTMLDialogElement | null = null

// Each action needs its own explicit consent. A second request cannot reuse the first answer.
export function confirmAction(action: string, message: string): Promise<boolean> {
  if (current) return Promise.resolve(false)
  return new Promise(resolve => {
    const dialog = document.createElement('dialog')
    current = dialog
    dialog.className = 'ep-confirm'
    dialog.setAttribute('aria-labelledby', 'ep-confirm-title')
    dialog.setAttribute('aria-describedby', 'ep-confirm-body')
    const title = document.createElement('h2')
    title.id = 'ep-confirm-title'
    title.textContent = action
    const description = document.createElement('p')
    description.id = 'ep-confirm-body'
    description.textContent = message
    const buttons = document.createElement('div')
    const cancel = document.createElement('button')
    const accept = document.createElement('button')
    cancel.type = accept.type = 'button'
    cancel.autofocus = true
    cancel.textContent = '取消'
    accept.textContent = action
    accept.className = 'ep-accept'
    buttons.append(cancel, accept)
    dialog.append(title, description, buttons)
    document.body.append(dialog)

    function finish(approved = false) {
      if (current !== dialog) return
      current = null
      window.removeEventListener('popstate', dismiss)
      window.removeEventListener('pagehide', dismiss)
      dialog.close()
      dialog.remove()
      resolve(approved)
    }
    function dismiss() { finish() }
    dialog.oncancel = event => { event.preventDefault(); dismiss() }
    dialog.onclose = dismiss
    dialog.onkeydown = event => event.stopPropagation()
    cancel.onclick = dismiss
    accept.onclick = () => finish(true)
    window.addEventListener('popstate', dismiss)
    window.addEventListener('pagehide', dismiss)
    try { dialog.showModal() } catch { dismiss() }
  })
}
