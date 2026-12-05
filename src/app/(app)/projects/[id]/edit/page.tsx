import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { ProjectForm } from "@/components/projects/project-form";
import { getProfiles } from "@/lib/auth";
import { getProject } from "@/lib/data/projects";
import { updateProject } from "../../actions";
import { requireId } from "@/lib/ids";

export const metadata = { title: "Edit project" };

export default async function EditProjectPage({ params }: PageProps<"/projects/[id]/edit">) {
  const id = requireId((await params).id);
  const [project, people] = await Promise.all([getProject(id), getProfiles()]);
  if (!project) notFound();
  return (
    <>
      <PageHeader title={`Edit ${project.name}`} back={{ href: `/projects/${id}`, label: "Back" }} />
      <ProjectForm action={updateProject.bind(null, id)} isEdit project={project} people={people} cancelHref={`/projects/${id}`} />
    </>
  );
}
