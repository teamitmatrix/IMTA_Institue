-- Fix list item 8: removes unsourced claims from two course descriptions.
-- Databases seeded before 24 Nov 2026 still hold the old text (the seed file
-- is already applied there); this brings them in line with data/courses.ts.
update public.courses
   set description = 'Prepare for interviews with AI. Rewrite your resume and LinkedIn, practice mock interviews with AI, and get ready to answer questions about your AI skills.'
 where slug = 'ai-for-job-seekers';

update public.courses
   set description = 'Study smarter with AI: research, note-taking, exam prep and projects, used honestly and within your university''s rules. Plus AI skills you can show employers.'
 where slug = 'ai-for-students';
