// FunMov deploy pipeline: builds client/, tests server/, and switches
// /opt/funmov/current to a new release on this Jenkins host.
pipeline {
  agent any

  options {
    disableConcurrentBuilds()
    timestamps()
    buildDiscarder(logRotator(numToKeepStr: '30'))
  }

  environment {
    APP_ROOT     = '/opt/funmov'
    RELEASES     = '/opt/funmov/releases'
    RELEASE      = "/opt/funmov/releases/${env.BUILD_NUMBER}"
    DB_PATH      = '/var/lib/funmov/funmov.sqlite'
    BACKUP_DIR   = '/var/backups/funmov'
    HEALTH_URL   = 'http://127.0.0.1:3000/'
    npm_config_audit = 'false'
    npm_config_fund  = 'false'
  }

  stages {
    stage('Build client') {
      steps {
        dir('client') {
          sh 'npm ci && npm run build'
        }
      }
    }

    stage('Test server') {
      steps {
        dir('server') {
          // A failing test fails the build; nothing is deployed.
          sh 'npm ci && npm test'
        }
      }
    }

    stage('Prepare server') {
      steps {
        dir('server') {
          sh 'npm ci --omit=dev'
        }
      }
    }

    stage('Backup DB') {
      steps {
        sh '''#!/bin/bash
          set -euo pipefail
          if [ -f "$DB_PATH" ]; then
            target="$BACKUP_DIR/funmov-$(date +%F-%H%M%S).db"
            sqlite3 "$DB_PATH" ".backup '$target'"
            echo "Backed up database to $target"
            ls -1t "$BACKUP_DIR"/funmov-*.db | tail -n +15 | xargs -r rm -f --
          else
            echo "No database at $DB_PATH yet; skipping backup."
          fi
        '''
      }
    }

    stage('Deploy') {
      steps {
        sh '''#!/bin/bash
          set -euo pipefail
          # Remember the live release so the failure handler can print a rollback.
          readlink -f "$APP_ROOT/current" > "$WORKSPACE/.previous-release" 2>/dev/null || : > "$WORKSPACE/.previous-release"

          mkdir -p "$RELEASE/server" "$RELEASE/client/dist"
          rsync -a --delete --exclude 'data/' --exclude '.env' server/ "$RELEASE/server/"
          rsync -a --delete client/dist/ "$RELEASE/client/dist/"
          chmod -R g+rX,o+rX "$RELEASE"

          ln -sfn "$RELEASE" "$APP_ROOT/current.tmp"
          mv -Tf "$APP_ROOT/current.tmp" "$APP_ROOT/current"
          sudo -n /usr/bin/systemctl restart funmov
        '''
      }
    }

    stage('Health check') {
      steps {
        sh '''#!/bin/bash
          set -uo pipefail
          for attempt in $(seq 1 30); do
            if curl -fsS -o /dev/null "$HEALTH_URL"; then
              echo "Healthy after $attempt attempt(s)."
              exit 0
            fi
            sleep 1
          done
          echo "Health check failed for 30 seconds."
          sudo -n /usr/bin/systemctl is-active funmov || true
          exit 1
        '''
      }
    }

    stage('Cleanup') {
      steps {
        sh '''#!/bin/bash
          set -euo pipefail
          live="$(readlink -f "$APP_ROOT/current")"
          ls -1 "$RELEASES" | grep -E '^[0-9]+$' | sort -n | head -n -5 | while read -r old; do
            [ "$RELEASES/$old" = "$live" ] && continue
            rm -rf -- "${RELEASES:?}/$old"
          done
          echo "Releases kept:"; ls -1 "$RELEASES" | sort -n
        '''
      }
    }
  }

  post {
    failure {
      sh '''#!/bin/bash
        previous="$(cat "$WORKSPACE/.previous-release" 2>/dev/null || true)"
        live="$(readlink -f "$APP_ROOT/current" 2>/dev/null || true)"
        echo "=================== ROLLBACK ==================="
        echo "Live release now: ${live:-none}"
        if [ -n "$previous" ] && [ "$previous" != "$live" ]; then
          echo "Run on the server to roll back:"
          echo "  sudo -u jenkins ln -sfn '$previous' $APP_ROOT/current.tmp && sudo -u jenkins mv -Tf $APP_ROOT/current.tmp $APP_ROOT/current && sudo systemctl restart funmov"
        else
          echo "The live release was not switched by this build; no rollback needed."
        fi
        echo "================================================"
      '''
    }
  }
}
