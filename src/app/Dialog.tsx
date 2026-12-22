// SPDX-FileCopyrightText: 2026 cedricbou
// SPDX-License-Identifier: LGPL-3.0-or-later
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'

/** In-app modal: the browser handles focus, Escape and the backdrop. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl bg-bg p-5 text-ink backdrop:bg-black/60"
    >
      <h2 id={titleId} className="text-xl font-bold">{title}</h2>
      <div className="mt-3 grid gap-5">{children}</div>
    </dialog>
  )
}
