"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, Github, Linkedin, Mail, Quote, ShieldCheck } from "lucide-react";
import SectionWrapper from "../layout/SectionWrapper";
import Container from "../layout/Container";

interface TeamMember {
  name: string;
  role: string;
  avatarPlaceholder: string;
  bio: string;
  email: string;
  github: string;
  linkedin: string;
}

export default function AboutUs() {
  const t = useTranslations("aboutUs");
  const team: TeamMember[] = [
    {
      name: t("name0"),
      role: t("role0"),
      avatarPlaceholder: "/placeholder-abdul-qadir.jpg",
      bio: t("bio0"),
      email: "abdulqadirsatti772@gmail.com",
      github: "https://github.com/AbdulQadir152",
      linkedin: "https://linkedin.com/in/abdul-qadirsatti",
    },
    {
      name: t("name1"),
      role: t("role1"),
      avatarPlaceholder: "/placeholder-shayan.jpg",
      bio: t("bio1"),
      email: "shayan710rm@gmail.com",
      github: "https://github.com/Shayanmustufa",
      linkedin: "https://www.linkedin.com/in/syed-shayan-mustufa-rizvi-796a04268",
    },
    {
      name: t("name2"),
      role: t("role2"),
      avatarPlaceholder: "/placeholder-arfeen.jpg",
      bio: t("bio2"),
      email: "siddiquiarfeenahmed@gmail.com",
      github: "https://github.com/decryptedsoul",
      linkedin: "https://www.linkedin.com/in/arfeen-ahmed-siddiqui-8842a92ba/",
    },
  ];
  const challenges = [
    { title: t("challenge1Title"), text: t("challenge1Text") },
    { title: t("challenge2Title"), text: t("challenge2Text") },
    { title: t("challenge3Title"), text: t("challenge3Text") },
  ];
  const solutions = [
    { title: t("solution1Title"), text: t("solution1Text") },
    { title: t("solution2Title"), text: t("solution2Text") },
    { title: t("solution3Title"), text: t("solution3Text") },
  ];

  return (
    <SectionWrapper id="about-us" className="py-24 bg-background-light relative">
      <Container>
        <div className="mx-auto mb-16 max-w-4xl overflow-hidden rounded-[32px] border border-primary/10 bg-primary/5 p-8 text-center md:p-12">
          <Quote aria-hidden="true" className="mx-auto mb-4 h-10 w-10 text-primary/35 rtl:scale-x-[-1]" />
          <p className="font-body text-xs font-bold uppercase tracking-widest text-accent-deep">
            {t("missionLabel")}
          </p>
          <h3 className="mx-auto mt-4 max-w-3xl font-display text-xl font-semibold leading-relaxed text-primary md:text-2xl">
            {t("missionText")}
          </h3>
        </div>

        <div className="mx-auto mb-24 grid max-w-5xl grid-cols-1 gap-8 md:grid-cols-2 md:gap-10">
          <article className="rounded-2xl border border-destructive/15 bg-surface p-8 shadow-sm">
            <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl border border-destructive/20 bg-destructive/10">
              <AlertTriangle aria-hidden="true" className="h-6 w-6 text-destructive" />
            </div>
            <h3 className="font-display text-xl font-semibold text-primary">{t("challengesTitle")}</h3>
            <div className="mt-4 flex flex-col gap-4 font-body text-sm leading-relaxed text-foreground-muted">
              {challenges.map((challenge) => (
                <p key={challenge.title}>
                  <strong className="text-foreground">{challenge.title} </strong>
                  {challenge.text}
                </p>
              ))}
            </div>
          </article>

          <article className="rounded-2xl border border-primary/15 bg-surface p-8 shadow-sm">
            <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl border border-primary/20 bg-primary/10">
              <ShieldCheck aria-hidden="true" className="h-6 w-6 text-primary" />
            </div>
            <h3 className="font-display text-xl font-semibold text-primary">{t("solutionsTitle")}</h3>
            <div className="mt-4 flex flex-col gap-4 font-body text-sm leading-relaxed text-foreground-muted">
              {solutions.map((solution) => (
                <p key={solution.title}>
                  <strong className="text-foreground">{solution.title} </strong>
                  {solution.text}
                </p>
              ))}
            </div>
          </article>
        </div>

        {/* Meet the Team */}
        <div>
          <div className="text-center max-w-2xl mx-auto mb-16">
            <p className="font-body text-xs font-bold text-accent uppercase tracking-widest">{t("eyebrow")}</p>
            <h2 className="font-display font-bold text-3xl text-primary mt-2">{t("title")}</h2>
            <p className="font-body text-sm text-foreground-muted mt-3">
              {t("description")}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            {team.map((member) => (
              <div
                key={member.name}
                className="bg-surface border border-border/10 rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow flex flex-col items-center text-center"
              >
                {/* Avatar Placeholder */}
                <div className="relative w-24 h-24 rounded-full overflow-hidden mb-5 bg-primary/5 border border-border/10 shrink-0">
                  <img
                    src={member.avatarPlaceholder}
                    alt={member.name}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      // Fallback if image path fails
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                </div>

                <h3 className="font-display font-bold text-lg text-primary">{member.name}</h3>
                <p className="font-body text-xs text-accent font-semibold uppercase tracking-wider mt-1">
                  {member.role}
                </p>
                <p className="font-body text-xs text-foreground-muted mt-3.5 leading-relaxed">
                  {member.bio}
                </p>

                {/* Contact Links */}
                <div className="mt-5 flex items-center gap-4">
                  <a
                    href={`mailto:${member.email}`}
                    className="text-primary hover:text-accent transition-colors cursor-pointer"
                    aria-label={t("email", { name: member.name })}
                    title={member.email}
                  >
                    <Mail className="h-5 w-5" />
                  </a>
                  <a
                    href={member.github}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:text-accent transition-colors cursor-pointer"
                    aria-label={t("github", { name: member.name })}
                  >
                    <Github className="h-5 w-5" />
                  </a>
                  <a
                    href={member.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:text-accent transition-colors cursor-pointer"
                    aria-label={t("linkedin", { name: member.name })}
                  >
                    <Linkedin className="h-5 w-5" />
                  </a>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-10 text-center font-display font-bold text-3xl text-primary">
            {t("guidance")}
          </p>
        </div>
      </Container>
    </SectionWrapper>
  );
}
