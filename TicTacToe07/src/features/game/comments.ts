import { QuickCommentDefinition } from '../../types/models';

export const QUICK_COMMENTS: readonly QuickCommentDefinition[] = [
  { id: 'thumbs_up', text: '👍' },
  { id: 'sweat_smile', text: '😅' },
  { id: 'clap', text: '👏' },
  { id: 'nice_move', text: 'Nice move!' },
  { id: 'your_turn', text: 'Your turn!' },
  { id: 'that_was_close', text: 'That was close!' },
  { id: 'think_fast', text: 'Think fast!' },
  { id: 'interesting_move', text: 'Interesting move!' },
  { id: 'is_that_your_best', text: 'Is that your best?' },
  { id: 'watch_this', text: 'Watch this!' },
  { id: 'not_so_easy', text: 'Not so easy!' },
  { id: 'making_this_interesting', text: "You're making this interesting!" },
  { id: 'good_game', text: 'Good game!' },
  { id: 'well_played', text: 'Well played!' },
  { id: 'lets_see', text: "Let's see what you've got!" },
];

export const QUICK_COMMENT_MAP: ReadonlyMap<string, QuickCommentDefinition> = new Map(
  QUICK_COMMENTS.map(item => [item.id, item]),
);
