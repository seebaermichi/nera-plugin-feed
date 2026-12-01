import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { loadYaml } from '@nera-static/test-utils'
import { defaults, normalizeConfig } from '../src/config.js'

const shipped = fileURLToPath(new URL('../config/feed.yaml', import.meta.url))

describe('config/feed.yaml', () => {
    it('lists every key with its default', () => {
        expect(loadYaml(shipped)).toEqual(defaults())
    })

    it('reads without a warning', () => {
        const warnings = []
        normalizeConfig(loadYaml(shipped), { warn: (msg) => warnings.push(msg) })
        expect(warnings).toEqual([])
    })
})
