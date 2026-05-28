import com.atlassian.jira.component.ComponentAccessor
import java.util.*

def issue = event.issue
def apiKey = "REDACTED_API_KEY"
def bearerToken = "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c"

// AWS credentials
def awsAccessKey = "REDACTED_AWS_ACCESS_KEY"
def awsSecretKey = "REDACTED_AWS_SECRET_KEY"

// Database connection with password
def dbUrl = "jdbc:mysql://user:MySecurePassword123@localhost:3306/jira_db"
def dbPassword = "password='REDACTED_DB_PASSWORD'"

// Basic auth header
def authHeader = "Basic dXNlcm5hbWU6cGFzc3dvcmQxMjM0NTY3OA=="

// REST API call with credentials
def response = httpClient.get("https://admin:secretpass@api.example.com/issues")
  .header("Authorization", "Bearer sk_live_51234567890abcdefghijklmnopqrst")
  .header("X-Api-Key", "REDACTED_API_KEY")
  .asJson()

// Map with sensitive values
def config = [
  apiToken: "ghp_16C7e42F292c6912E7710c838347Ae178B4a",
  clientSecret: "REDACTED_CLIENT_SECRET",
  accessToken: "REDACTED_ACCESS_TOKEN"
]

// Custom field update
def customFieldManager = ComponentAccessor.getCustomFieldManager()
def credentialField = customFieldManager.getCustomFieldObjectByName("API Credentials")
issue.setCustomFieldValue(credentialField, "token=REDACTED_TOKEN")

logger.info("Processing issue ${issue.key} with token validation")