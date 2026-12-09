import { AiOpponentProfile, AvatarId } from '../../types/models';

const difficulties: AiOpponentProfile['difficulty'][] = ['Beginner', 'Easy', 'Medium', 'Hard', 'Expert'];
const personalities: AiOpponentProfile['personality'][] = ['random', 'defensive', 'aggressive', 'strategic'];
const names = ['Nova', 'Pixel', 'Sage', 'Blitz', 'Echo', 'Orbit', 'Mochi', 'Rook'];
const avatars: AvatarId[] = ['robot', 'comet', 'owl', 'fox', 'star', 'cat', 'robot', 'comet'];
const accuracy: Record<AiOpponentProfile['difficulty'], number> = { Beginner: 0.38, Easy: 0.62, Medium: 0.82, Hard: 0.96, Expert: 1 };

export const AI_PROFILES: readonly AiOpponentProfile[] = difficulties.flatMap(difficulty =>
  names.map((name, variantIndex) => {
    const personality = personalities[variantIndex % personalities.length];
    return {
    id: `${difficulty.toLowerCase()}-${personality}-${variantIndex + 1}`,
    displayName: `${name} ${difficulty}`,
    avatarId: avatars[variantIndex],
    difficulty,
    personality,
    strategy: { tacticalAccuracy: accuracy[difficulty], useMinimax: difficulty === 'Expert', prefersCorners: personality === 'strategic' || personality === 'defensive' },
    reactionDelayMs: difficulty === 'Beginner' ? 250 : 420 + variantIndex * 25,
    description: `${difficulty} ${personality} opponent`,
  };
  }),
);
