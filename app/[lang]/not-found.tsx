import NotFoundView from "@/components/NotFoundView";

/** 404 inside the site shell (header and footer come from app/[lang]/layout). */
export default function NotFound() {
  return <NotFoundView locale="en" />;
}
