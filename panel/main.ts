import { exportFrame } from '../src/export-frame.ts'
import { mount } from '../ui/app.ts'

await mount(document.getElementById('app')!, exportFrame(orca))
