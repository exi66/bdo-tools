import { notFound } from 'next/navigation';

// Without this an unknown address gets the framework's own 404, outside the layout.
export default function Unknown() {
  notFound();
}
