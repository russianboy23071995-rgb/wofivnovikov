CREATE POLICY "unterlagen own read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'unterlagen' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "unterlagen own insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'unterlagen' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "unterlagen own delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'unterlagen' AND (storage.foldername(name))[1] = auth.uid()::text);