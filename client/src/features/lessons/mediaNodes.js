import { Node } from '@tiptap/react';
import { isLessonImage, playerUrl, youtubeId } from './lessonMedia.js';

const block = { group: 'block', atom: true, draggable: true };

/** An uploaded image. Images from anywhere else, such as pasted ones, are left out. */
export const LessonImage = Node.create({
  name: 'lessonImage',
  ...block,
  addAttributes: () => ({
    src: { default: null },
    alt: { default: '' },
    width: { default: null },
    height: { default: null },
  }),
  parseHTML: () => [
    { tag: 'img[src]', getAttrs: (element) => isLessonImage(element.getAttribute('src')) && null },
  ],
  renderHTML: ({ HTMLAttributes }) => ['img', HTMLAttributes],
});

/** A YouTube video, kept as its id and rendered as the player. */
export const LessonVideo = Node.create({
  name: 'lessonVideo',
  ...block,
  addAttributes: () => ({
    videoId: {
      default: null,
      parseHTML: (element) => youtubeId(element.getAttribute('src')),
      renderHTML: ({ videoId }) => ({ src: playerUrl(videoId) }),
    },
    title: { default: 'Video' },
  }),
  parseHTML: () => [
    {
      tag: 'iframe[src]',
      getAttrs: (element) => youtubeId(element.getAttribute('src')) !== null && null,
    },
  ],
  renderHTML: ({ HTMLAttributes }) => [
    'iframe',
    {
      ...HTMLAttributes,
      allowfullscreen: 'true',
      referrerpolicy: 'strict-origin-when-cross-origin',
    },
  ],
  // The player would swallow clicks, so in the editor it lies inert in a box that can be selected.
  addNodeView:
    () =>
    ({ node }) => {
      const dom = document.createElement('div');
      dom.className = 'video-box';
      const player = document.createElement('iframe');
      player.src = playerUrl(node.attrs.videoId);
      player.title = node.attrs.title;
      player.tabIndex = -1;
      player.referrerPolicy = 'strict-origin-when-cross-origin';
      dom.append(player);
      return { dom };
    },
});
