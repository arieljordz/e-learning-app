import { Link } from 'react-router';

/** Product name, linked to the home page, in the color of the text around it. */
export default function Brand() {
  return (
    <Link
      to="/"
      className="inline-flex min-h-11 items-center text-xl font-extrabold tracking-tight"
    >
      LearnHub
    </Link>
  );
}
