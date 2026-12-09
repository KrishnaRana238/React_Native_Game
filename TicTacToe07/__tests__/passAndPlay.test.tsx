import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text, TextInput } from 'react-native';
import { GameSessionScreen } from '../src/screens/game/GameSessionScreen';
import { PassAndPlayScreen } from '../src/screens/PassAndPlayScreen';

jest.mock('../src/context/AppContext', () => ({
  useApp: () => ({
    profile: {
      id: 'user-1',
      displayName: 'Krishna',
      username: 'krishna',
      avatarId: 'comet',
      provider: 'google',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  }),
}));

jest.mock('../src/services/storage/storage', () => ({
  storage: {
    read: async (_key: string, _fallback: unknown) => ({ playerA: 'Krishna', playerB: 'Sam' }),
    write: async () => undefined,
  },
}));

jest.mock('../src/screens/game/GameSessionScreen', () => ({ GameSessionScreen: () => null }));

async function renderSetup(): Promise<ReactTestRenderer.ReactTestRenderer> {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<PassAndPlayScreen theme="midnight" onHome={jest.fn()} />);
  });
  return renderer;
}

function inputs(renderer: ReactTestRenderer.ReactTestRenderer) {
  return renderer.root.findAllByType(TextInput);
}

test('keeps inputs empty, shows suggestions separately, validates names, and starts with entered values', async () => {
  const renderer = await renderSetup();

  // Inputs must NOT be pre-filled
  expect(inputs(renderer).map(input => input.props.value)).toEqual(['', '']);

  // Suggested names are shown separately as helper text
  const texts = renderer.root.findAllByType(Text).map(node => {
    const c = node.props.children;
    return Array.isArray(c) ? c.join('') : String(c ?? '');
  });
  expect(texts).toContain('Suggested name: Krishna');
  expect(texts).toContain('Suggested name: Sam');

  // Cannot start with empty inputs (suggestions are not treated as entered values)
  await ReactTestRenderer.act(async () => renderer.root.findByProps({ accessibilityLabel: 'Start match' }).props.onPress());
  expect(renderer.root.findAll(node => node.type === Text && node.props.accessibilityRole === 'alert')).toHaveLength(1);

  // Use Suggested Name chip fills Player 1 input
  await ReactTestRenderer.act(async () => renderer.root.findByProps({ accessibilityLabel: 'Use Suggested Name for Player 1' }).props.onPress());
  expect(inputs(renderer)[0].props.value).toBe('Krishna');

  // Duplicate names rejected
  await ReactTestRenderer.act(async () => inputs(renderer)[1].props.onChangeText('krishna'));
  await ReactTestRenderer.act(async () => renderer.root.findByProps({ accessibilityLabel: 'Start match' }).props.onPress());
  expect(renderer.root.findAll(node => node.type === Text && node.props.accessibilityRole === 'alert')).toHaveLength(1);

  // Valid distinct name for Player 2 starts the match
  await ReactTestRenderer.act(async () => inputs(renderer)[1].props.onChangeText('  Jordan  '));
  await ReactTestRenderer.act(async () => renderer.root.findByProps({ accessibilityLabel: 'Start match' }).props.onPress());
  const session = renderer.root.findByType(GameSessionScreen);
  expect(session.props.config).toMatchObject({
    format: 'single',
    playerX: { name: 'Krishna' },
    playerO: { name: 'Jordan' },
  });

  await ReactTestRenderer.act(async () => renderer.unmount());
});
