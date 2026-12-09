FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends postgresql postgresql-client && rm -rf /var/lib/apt/lists/*
RUN useradd -m -u 1000 user
USER user
ENV PGHOST=localhost PGPORT=5433 PGUSER=user PGDATABASE=flight_analytics
WORKDIR /home/user/app
COPY --chown=user requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY --chown=user . .
EXPOSE 7860
CMD ["bash", "start.sh"]
