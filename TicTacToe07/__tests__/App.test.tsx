import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App, { findWinningLine } from '../src/App';

jest.mock('react-native-snackbar', () => ({
  Snackbar: { show: jest.fn(), LENGTH_SHORT: 0 },
}));
jest.mock('react-native-vector-icons/FontAwesome', () => 'MockIcon');

async function startGame(renderer: ReactTestRenderer.ReactTestRenderer) {
  const inputs = renderer.root.findAllByType('TextInput' as never);
  await ReactTestRenderer.act(() => {
    inputs[0].props.onChangeText('Alex');
    inputs[1].props.onChangeText('Sam');
  });
  const start = renderer.root.findByProps({
    accessibilityLabel: '🎮  Start Game',
  });
  await ReactTestRenderer.act(() => start.props.onPress());
}

async function play(
  renderer: ReactTestRenderer.ReactTestRenderer,
  moves: number[],
) {
  for (const index of moves) {
    const cell = renderer.root.findByProps({
      accessibilityLabel: `Board cell ${index + 1}, empty`,
    });
    await ReactTestRenderer.act(() => cell.props.onPress());
  }
}

async function createGame() {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(<App />);
  });
  await startGame(renderer);
  return renderer;
}

test('registers players, celebrates an X win, and starts the next round', async () => {
  const renderer = await createGame();
  expect(
    renderer.root.findAllByProps({ accessibilityLabel: '↶  Undo' }),
  ).toHaveLength(0);
  await play(renderer, [0, 3, 1, 4, 2]);
  expect(
    renderer.root.findAllByProps({ children: 'Alex Wins! 🎉' }).length,
  ).toBeGreaterThan(0);
  expect(renderer.root.findAllByProps({ children: 1 }).length).toBeGreaterThan(
    0,
  );
  expect(renderer.root.findByProps({ testID: 'win-celebration' })).toBeTruthy();
  await ReactTestRenderer.act(() =>
    renderer.root
      .findByProps({ accessibilityLabel: '🔄  Next Round' })
      .props.onPress(),
  );
  await ReactTestRenderer.act(
    () => new Promise(resolve => setTimeout(resolve, 220)),
  );
  expect(
    renderer.root.findAll(
      node => node.props.accessibilityLabel === 'Board cell 1, empty',
    ).length,
  ).toBeGreaterThan(0);
  expect(
    renderer.root.findAllByProps({ children: 'Alex Wins! 🎉' }),
  ).toHaveLength(0);
  expect(renderer.root.findAllByProps({ children: 1 }).length).toBeGreaterThan(
    0,
  );
  await ReactTestRenderer.act(() =>
    renderer.root
      .findByProps({ accessibilityLabel: '🏠  New Match' })
      .props.onPress(),
  );
  const inputs = renderer.root.findAllByType('TextInput' as never);
  await ReactTestRenderer.act(() => {
    inputs[0].props.onChangeText('Alex');
    inputs[1].props.onChangeText('Sam');
  });
  await ReactTestRenderer.act(() =>
    renderer.root
      .findByProps({ accessibilityLabel: '🎮  Start Game' })
      .props.onPress(),
  );
  expect(renderer.root.findAllByProps({ children: 1 })).toHaveLength(0);
  await ReactTestRenderer.act(() => renderer.unmount());
});

test('handles an O win and a draw', async () => {
  const oWin = await createGame();
  await play(oWin, [0, 3, 1, 4, 8, 5]);
  expect(
    oWin.root.findAllByProps({ children: 'Sam Wins! 🎉' }).length,
  ).toBeGreaterThan(0);
  expect(oWin.root.findByProps({ testID: 'win-celebration' })).toBeTruthy();
  await ReactTestRenderer.act(() => oWin.unmount());

  const draw = await createGame();
  await play(draw, [0, 1, 2, 4, 3, 6, 7, 5, 8]);
  expect(
    draw.root.findAllByProps({ children: "It's a Draw! 🤝" }).length,
  ).toBeGreaterThan(0);
  expect(draw.root.findAllByProps({ testID: 'win-celebration' })).toHaveLength(
    0,
  );
  await ReactTestRenderer.act(() => draw.unmount());
});

test('ignores repeated taps on an occupied cell and restarts a match', async () => {
  const renderer = await createGame();
  const cell = renderer.root.findByProps({
    accessibilityLabel: 'Board cell 1, empty',
  });
  await ReactTestRenderer.act(() => {
    cell.props.onPress();
    cell.props.onPress();
  });
  expect(
    renderer.root.findAll(
      node => node.props.accessibilityLabel === 'Board cell 1, cross',
    ).length,
  ).toBeGreaterThan(0);
  await ReactTestRenderer.act(() =>
    renderer.root
      .findByProps({ accessibilityLabel: '🏠  New Match' })
      .props.onPress(),
  );
  expect(renderer.root.findAllByType('TextInput' as never)).toHaveLength(2);
  await ReactTestRenderer.act(() => renderer.unmount());
});

test('detects each of the eight winning lines', () => {
  const lines = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];
  for (const line of lines) {
    const board = Array(9).fill('empty');
    line.forEach(index => {
      board[index] = 'cross';
    });
    expect(findWinningLine(board)).toEqual(line);
  }
});

test('rejects blank and duplicate player names before starting', async () => {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(<App />);
  });
  const start = () =>
    renderer.root
      .findByProps({ accessibilityLabel: '🎮  Start Game' })
      .props.onPress();
  await ReactTestRenderer.act(() => start());
  expect(
    renderer.root.findAllByProps({ children: 'Please enter both player names' })
      .length,
  ).toBeGreaterThan(0);
  const inputs = renderer.root.findAllByType('TextInput' as never);
  await ReactTestRenderer.act(() => {
    inputs[0].props.onChangeText(' Alex ');
    inputs[1].props.onChangeText('alex');
  });
  await ReactTestRenderer.act(() => start());
  expect(
    renderer.root.findAllByProps({ children: 'Player names must be different' })
      .length,
  ).toBeGreaterThan(0);
  await ReactTestRenderer.act(() => inputs[1].props.onChangeText('Sam'));
  await ReactTestRenderer.act(() => start());
  expect(
    renderer.root.findAll(
      node => node.props.accessibilityLabel === 'Board cell 1, empty',
    ).length,
  ).toBeGreaterThan(0);
  await ReactTestRenderer.act(() => renderer.unmount());
});
