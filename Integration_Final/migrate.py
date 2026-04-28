import psycopg2

try:
    conn = psycopg2.connect("postgresql://postgres:1234@localhost/interview_db")
    cur = conn.cursor()
    
    print("Checking for missing columns...")
    
    # Add question_index to audio_transcripts if missing
    try:
        cur.execute("ALTER TABLE audio_transcripts ADD COLUMN question_index INTEGER DEFAULT 0;")
        print("Added question_index to audio_transcripts.")
    except psycopg2.errors.DuplicateColumn:
        conn.rollback()
        print("question_index already exists in audio_transcripts.")
    else:
        conn.commit()

    conn.close()
    print("Migration finished.")
except Exception as e:
    print(f"Migration error: {e}")
