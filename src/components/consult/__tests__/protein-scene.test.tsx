import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { ProteinScene } from '../scenes/ProteinScene'
import { resolveSceneDef } from '@/lib/consult/flow'
import { trainingDays } from '@/lib/consult/training'
import { EMPTY_ANSWERS, type ConsultAnswers } from '@/lib/consult/types'

/** The protein check on screen: one way to answer, a meal at a time (rebuilt 2026-11-29). */
const START: ConsultAnswers = { ...EMPTY_ANSWERS, route: 'deep', goals: ['performance'], age: '25-34', training: trainingDays(['gym', 'rest', 'gym', 'rest', 'gym', 'rest', 'rest']) }

function Harness({ from = START }: { from?: ConsultAnswers }) {
  const [answers, setAnswers] = useState(from)
  return <ProteinScene scene={resolveSceneDef('protein', answers)} answers={answers} onAnswer={(p) => setAnswers((a) => ({ ...a, ...p }))} comfort={false} order={[]} onEdit={() => {}} />
}

const verdict = () => document.querySelector('[data-protein-verdict]')!
const meals = (...picks: string[]) => picks.forEach((name) => fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${name}`) })))

it('asks one meal at a time, by when it happens, with no second way to answer', () => {
  render(<Harness />)
  expect(screen.getByText('Your first meal of the day')).toBeInTheDocument()
  expect(screen.getByText('Breakfast, or whenever you first eat.')).toBeInTheDocument()
  expect(screen.queryByText(/instead/i)).toBeNull()
  meals('Something light')
  expect(screen.getByText('Lunch, or your middle meal')).toBeInTheDocument()
  meals('Something light')
  expect(screen.getByText('Your main meal')).toBeInTheDocument()
  meals('Some protein')
  expect(screen.getByText('Snacks and drinks')).toBeInTheDocument()
})

it('shows no target before the estimate, then the number against their range', () => {
  render(<Harness />)
  expect(verdict().textContent).toBe('')
  meals('Something with protein', 'Something light', 'Something light', 'Not really')
  // 25 + 20 + 10 + 0; no weight yet, so no range.
  expect(verdict()).toHaveTextContent('About 55g a day. Add your weight above and I’ll put a number on it.')
  expect(screen.getByText('You lift, which moves your number up.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '75–90kg' }))
  expect(verdict()).toHaveTextContent('About 55g a day · your range 130–180g')
  expect(verdict()).toHaveTextContent('About 75g under the range for your size and training.')
  fireEvent.click(screen.getByRole('radio', { name: 'Bigger than most' }))
  expect(verdict()).toHaveTextContent('About 65g a day')
})

it('lets a meal be asked again, and keeps the others', () => {
  render(<Harness />)
  meals('Something with protein', 'A proper portion of protein')
  fireEvent.click(screen.getByRole('button', { name: 'First meal: Something with protein' }))
  expect(screen.getByText('Your first meal of the day')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Lunch: A proper portion of protein' })).toBeInTheDocument()
})

it('gives examples from the plate they built: tofu and lentils for a plant-based one', () => {
  render(<Harness from={{ ...START, plate: ['beans', 'greens', 'nuts'] }} />)
  expect(screen.getByRole('radio', { name: /Something with protein Tofu, soya yoghurt or beans/ })).toBeInTheDocument()
  meals('Something light')
  expect(screen.getByRole('radio', { name: /A proper portion of protein Like a block of tofu or a bowl of lentils/ })).toBeInTheDocument()
})

it('takes "I’m not sure" as an answer, with nothing to compare, and can be taken back', () => {
  render(<Harness />)
  fireEvent.click(screen.getByRole('button', { name: 'I’m not sure, skip this' }))
  expect(screen.getByText('No problem. I’ll go on what you eat most weeks instead.')).toBeInTheDocument()
  expect(screen.queryByText('Your first meal of the day')).toBeNull()
  expect(verdict().textContent).toBe('')
  fireEvent.click(screen.getByRole('button', { name: 'Answer it after all' }))
  expect(screen.getByText('Your first meal of the day')).toBeInTheDocument()
})
