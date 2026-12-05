import { PageHeader } from "@/components/page-header";
import { ProjectForm } from "@/components/projects/project-form";
import { getCurrentProfile, getProfiles } from "@/lib/auth";
import { createProject } from "../actions";

export const metadata = { title: "New project" };

export default async function NewProjectPage() {
  const [me, people] = await Promise.all([getCurrentProfile(), getProfiles()]);
  return (
    <>
      <PageHeader title="New project" back={{ href: "/projects", label: "Projects" }} />
      <ProjectForm action={createProject} isEdit={false} project={{ owner_id: me.id, status: "planning" }} people={people} cancelHref="/projects" />
    </>
  );
}
