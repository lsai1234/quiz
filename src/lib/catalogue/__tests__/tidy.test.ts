import { plainFlavour, plainWarning } from '../tidy'
import { shortNameOf } from '../short-name'

describe('plainFlavour', () => {
  it('drops the barcode, the size and the product’s own name', () => {
    expect(plainFlavour('Professional, Chocolate Coconut (EAN 5999100021877) - 500 grams', '100% Whey Protein Professional')).toBe('Chocolate Coconut')
    expect(plainFlavour('Hydration+, Lemon & Lime - 240 grams', 'Hydration+')).toBe('Lemon & Lime')
  })
  it('spells it right', () => {
    expect(plainFlavour('Strawberry Cheescake', 'Vegan Protein')).toBe('Strawberry Cheesecake')
  })
  it('leaves a flavour that has nothing wrong with it', () => {
    expect(plainFlavour('Peach, Mango', 'Xtend')).toBe('Peach, Mango')
    expect(plainFlavour('Chocolate', 'Whey')).toBe('Chocolate')
  })
})

describe('plainWarning', () => {
  it('says what is in it, not a diagnosis', () => {
    expect(plainWarning('milk allergy')).toBe('Contains milk')
    expect(plainWarning('Keep cool')).toBe('Keep cool')
  })
})

describe('a name that says what it is', () => {
  it.each([
    [{ title: 'Double Strength L-Theanine' }],
    [{ title: 'Double Strength L-Theanine', shortName: 'Double Strength' }],
  ])('%j is L-Theanine', (p) => {
    expect(shortNameOf(p)).toBe('L-Theanine')
  })
})
