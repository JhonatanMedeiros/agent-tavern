import { exportFrame } from '../src/export-frame.ts'
import { mount } from '../ui/app.ts'

// The .tavern file only opens the hall: nothing is read from it or written to it.
await orca.document?.get()
await mount(document.getElementById('app')!, exportFrame(orca))
