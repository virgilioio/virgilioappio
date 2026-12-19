import { describe, expect, it } from 'vitest'
import { seniorityLabel, sourceLabel } from '@/lib/candidateLabels'

describe('sourceLabel', () => {
  it('names Gio Helper however it is stored', () => {
    expect(sourceLabel('gio_helper')).toBe('Gio Helper')
    expect(sourceLabel('Gio Helper')).toBe('Gio Helper')
    expect(sourceLabel(' GIO_HELPER ')).toBe('Gio Helper')
  })

  it('keeps the old LinkedIn extension apart from Gio Helper', () => {
    expect(sourceLabel('linkedin_extension')).toBe('LinkedIn extension')
  })

  it('reads the stored keys in words and leaves the rest as typed', () => {
    expect(sourceLabel('public_posting')).toBe('Careers page')
    expect(sourceLabel('csv_import')).toBe('Import')
    expect(sourceLabel('OCC Mundial')).toBe('OCC')
    expect(sourceLabel('GoHire')).toBe('GoHire')
  })

  it('is empty for nothing', () => {
    expect(sourceLabel(null)).toBeNull()
    expect(sourceLabel('  ')).toBeNull()
  })
})

describe('seniorityLabel', () => {
  it('reads C-level', () => {
    expect(seniorityLabel('c_level')).toBe('C-level')
  })
})
