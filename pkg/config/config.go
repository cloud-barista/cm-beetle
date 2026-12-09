package config

import (
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strings"

	"github.com/spf13/viper"
)

var (
	RuntimeConfig Config
	Beetle        BeetleConfig
	Tumblebug     TumblebugConfig
)

type Config struct {
	Beetle BeetleConfig `mapstructure:"beetle"`
}

type BeetleConfig struct {
	Root              string            `mapstructure:"root"`
	Self              SelfConfig        `mapstructure:"self"`
	API               ApiConfig         `mapstructure:"api"`
	UI                UiConfig          `mapstructure:"ui"`
	LKVStore          LkvStoreConfig    `mapstructure:"lkvstore"`
	Artifact          ArtifactConfig    `mapstructure:"artifact"`
	Postgres          PostgresConfig    `mapstructure:"postgres"`
	LogFile           LogfileConfig     `mapstructure:"logfile"`
	LogLevel          string            `mapstructure:"loglevel"`
	LogWriter         string            `mapstructure:"logwriter"`
	LogMaskingEnabled *bool             `mapstructure:"log_masking_enabled"`
	Node              NodeConfig        `mapstructure:"node"`
	AutoControl       AutoControlConfig `mapstructure:"autocontrol"`
	Tumblebug         TumblebugConfig   `mapstructure:"tumblebug"`
}

type SelfConfig struct {
	Endpoint string `mapstructure:"endpoint"`
}

type ApiConfig struct {
	Allow    AllowConfig `mapstructure:"allow"`
	Auth     AuthConfig  `mapstructure:"auth"`
	Username string      `mapstructure:"username"`
	Password string      `mapstructure:"password"`
}

type UiConfig struct {
	Enabled bool   `mapstructure:"enabled"`
	Path    string `mapstructure:"path"`
}

type AllowConfig struct {
	Origins string `mapstructure:"origins"`
}
type AuthConfig struct {
	Enabled bool   `mapstructure:"enabled"`
	Mode    string `mapstructure:"mode"` // basic or jwt
}

type LkvStoreConfig struct {
	Path string `mapstructure:"path"`
}

type ArtifactConfig struct {
	Path string `mapstructure:"path"`
}

type PostgresConfig struct {
	Endpoint string `mapstructure:"endpoint"`
	Host     string `mapstructure:"host"`
	Port     int    `mapstructure:"port"`
	Database string `mapstructure:"database"`
	User     string `mapstructure:"user"`
	Password string `mapstructure:"password"`
	SSLMode  string `mapstructure:"sslmode"`
}

type LogfileConfig struct {
	Path       string `mapstructure:"path"`
	MaxSize    int    `mapstructure:"maxsize"`
	MaxBackups int    `mapstructure:"maxbackups"`
	MaxAge     int    `mapstructure:"maxage"`
	Compress   bool   `mapstructure:"compress"`
}

type NodeConfig struct {
	Env string `mapstructure:"env"`
}

type AutoControlConfig struct {
	DurationMilliSec int `mapstructure:"duration_ms"`
}

type TumblebugConfig struct {
	Endpoint  string             `mapstructure:"endpoint"`
	RestUrl   string             `mapstructure:"resturl"`
	API       TumblebugApiConfig `mapstructure:"api"`
	Retrieval RetrievalConfig    `mapstructure:"retrieval"`
}

type TumblebugApiConfig struct {
	Username string `mapstructure:"username"`
	Password string `mapstructure:"password"`
}

// RetrievalConfig describes the rate limit CB-Tumblebug enforces on its retrieval APIs, so Beetle
// can pace its own calls to stay under it. This is not TB's global limit: TB caps those routes far
// more tightly. TB applies it per client IP, so it governs the whole Beetle process. State TB's
// actual limit in RequestsPerSec; Beetle subtracts its own margin. MaxWaitSec is how long a call
// may wait for a slot before giving up with 503. See pkg/client/tumblebug/call_pacer.go.
type RetrievalConfig struct {
	RequestsPerSec float64 `mapstructure:"requests_per_sec"`
	MaxWaitSec     int     `mapstructure:"max_wait_sec"`
}

func Init() {
	viper.AddConfigPath("../../conf/") // for development
	viper.AddConfigPath(".")           // for production
	viper.AddConfigPath("./conf/")     // for production
	viper.SetConfigType("yaml")
	viper.SetConfigName("config")

	err := viper.ReadInConfig()
	if err != nil {
		log.Printf("No main config file, using default settings: %s", err)
	}

	// Explicitly bind environment variables to configuration keys
	bindEnvironmentVariables()

	replacer := strings.NewReplacer(".", "_")
	viper.SetEnvKeyReplacer(replacer)
	viper.AutomaticEnv()

	if viper.GetString("beetle.root") == "" {
		log.Println("Finding project root by using project name")

		projectRoot := findProjectRoot("cm-beetle")
		viper.Set("beetle.root", projectRoot)
	}

	if err := viper.Unmarshal(&RuntimeConfig); err != nil {
		log.Fatalf("Unable to decode into struct: %v", err)
	}
	Beetle = RuntimeConfig.Beetle
	if Beetle.Tumblebug.RestUrl == "" {
		Beetle.Tumblebug.RestUrl = Beetle.Tumblebug.Endpoint + "/tumblebug"
	}
	Tumblebug = Beetle.Tumblebug

	// Print settings if in development mode
	if Beetle.Node.Env == "development" {
		settings := viper.AllSettings()
		recursivePrintMap(settings, "")
	}
}

// NVL is func for null value logic
func NVL(str string, def string) string {
	if len(str) == 0 {
		return def
	}
	return str
}

func findProjectRoot(projectName string) string {
	execPath, err := os.Executable()
	if err != nil {
		log.Fatalf("Error getting executable path: %v", err)
	}
	execDir := filepath.Dir(execPath)
	projectRoot, err := checkProjectRootInParentDirectory(projectName, execDir)
	if err != nil {
		fmt.Printf("Set current directory as project root directory (%v)\n", err)
		log.Printf("Set current directory as project root directory (%v)", err)
		projectRoot = execDir
	}
	fmt.Printf("Project root directory: %s\n", projectRoot)
	log.Printf("Project root directory: %s\n", projectRoot)
	return projectRoot
}

func checkProjectRootInParentDirectory(projectName string, execDir string) (string, error) {

	// Append a path separator to the project name for accurate matching
	projectNameWithSeparator := projectName + string(filepath.Separator)
	// Find the last index of the project name with the separator
	index := strings.LastIndex(execDir, projectNameWithSeparator)
	if index == -1 {
		return "", errors.New("project name not found in the path")
	}

	// Cut the string up to the index + length of the project name
	result := execDir[:index+len(projectNameWithSeparator)-1]

	return result, nil
}

func recursivePrintMap(m map[string]interface{}, prefix string) {
	for k, v := range m {
		fullKey := prefix + k
		if nestedMap, ok := v.(map[string]interface{}); ok {
			// Recursive call for nested maps
			recursivePrintMap(nestedMap, fullKey+".")
		} else {
			val := v
			lowerKey := strings.ToLower(fullKey)
			if strings.Contains(lowerKey, "password") || strings.Contains(lowerKey, "secret") || strings.Contains(lowerKey, "token") {
				val = "********"
			}
			// Print current key-value pair
			log.Printf("Key: %s, Value: %v\n", fullKey, val)
		}
	}
}

func bindEnvironmentVariables() {
	// Explicitly bind environment variables to configuration keys
	viper.BindEnv("beetle.root", "BEETLE_ROOT")
	viper.BindEnv("beetle.self.endpoint", "BEETLE_SELF_ENDPOINT")
	viper.BindEnv("beetle.api.allow.origins", "BEETLE_API_ALLOW_ORIGINS")
	viper.BindEnv("beetle.api.auth.enabled", "BEETLE_API_AUTH_ENABLED")
	viper.BindEnv("beetle.api.auth.mode", "BEETLE_API_AUTH_MODE")
	viper.BindEnv("beetle.api.username", "BEETLE_API_USERNAME")
	viper.BindEnv("beetle.api.password", "BEETLE_API_PASSWORD")
	viper.BindEnv("beetle.ui.enabled", "BEETLE_UI_ENABLED")
	viper.BindEnv("beetle.ui.path", "BEETLE_UI_PATH")
	viper.BindEnv("beetle.lkvstore.path", "BEETLE_LKVSTORE_PATH")
	viper.BindEnv("beetle.artifact.path", "BEETLE_ARTIFACT_PATH")
	viper.BindEnv("beetle.postgres.endpoint", "BEETLE_POSTGRES_ENDPOINT")
	viper.BindEnv("beetle.postgres.host", "BEETLE_POSTGRES_HOST")
	viper.BindEnv("beetle.postgres.port", "BEETLE_POSTGRES_PORT")
	viper.BindEnv("beetle.postgres.database", "BEETLE_POSTGRES_DATABASE")
	viper.BindEnv("beetle.postgres.user", "BEETLE_POSTGRES_USER")
	viper.BindEnv("beetle.postgres.password", "BEETLE_POSTGRES_PASSWORD")
	viper.BindEnv("beetle.postgres.sslmode", "BEETLE_POSTGRES_SSLMODE")
	viper.BindEnv("beetle.logfile.path", "BEETLE_LOGFILE_PATH")
	viper.BindEnv("beetle.logfile.maxsize", "BEETLE_LOGFILE_MAXSIZE")
	viper.BindEnv("beetle.logfile.maxbackups", "BEETLE_LOGFILE_MAXBACKUPS")
	viper.BindEnv("beetle.logfile.maxage", "BEETLE_LOGFILE_MAXAGE")
	viper.BindEnv("beetle.logfile.compress", "BEETLE_LOGFILE_COMPRESS")
	viper.BindEnv("beetle.loglevel", "BEETLE_LOGLEVEL")
	viper.BindEnv("beetle.logwriter", "BEETLE_LOGWRITER")
	viper.BindEnv("beetle.log_masking_enabled", "BEETLE_LOG_MASKING_ENABLED")
	viper.BindEnv("beetle.node.env", "BEETLE_NODE_ENV")
	viper.BindEnv("beetle.autocontrol.duration_ms", "BEETLE_AUTOCONTROL_DURATION_MS")
	viper.BindEnv("beetle.tumblebug.endpoint", "BEETLE_TUMBLEBUG_ENDPOINT")
	viper.BindEnv("beetle.tumblebug.resturl", "BEETLE_TUMBLEBUG_REST_URL")
	viper.BindEnv("beetle.tumblebug.api.username", "BEETLE_TUMBLEBUG_API_USERNAME")
	viper.BindEnv("beetle.tumblebug.api.password", "BEETLE_TUMBLEBUG_API_PASSWORD")
	viper.BindEnv("beetle.tumblebug.retrieval.requests_per_sec", "BEETLE_TUMBLEBUG_RETRIEVAL_REQUESTS_PER_SEC")
	viper.BindEnv("beetle.tumblebug.retrieval.max_wait_sec", "BEETLE_TUMBLEBUG_RETRIEVAL_MAX_WAIT_SEC")
}

// TODO: Implement security validation for authentication configuration
// ValidateAuthConfig validates authentication settings to prevent use of default credentials in production
// func ValidateAuthConfig(auth ApiConfig) error {
// 	// Check for default credentials
// 	if auth.Username == "default" && auth.Password == "default" {
// 		return errors.New("using default credentials in production is not allowed")
// 	}
//
// 	// Validate password complexity
// 	if len(auth.Password) < 8 {
// 		return errors.New("password must be at least 8 characters long")
// 	}
//
// 	// Check for weak passwords
// 	weakPasswords := []string{"password", "123456", "admin", "default"}
// 	for _, weak := range weakPasswords {
// 		if auth.Password == weak {
// 			return errors.New("password is too weak")
// 		}
// 	}
//
// 	return nil
// }

// TODO: Implement comprehensive configuration validation
// ValidateConfiguration validates all configuration settings for security and operational requirements
// func ValidateConfiguration() error {
// 	// Validate authentication configuration
// 	if err := ValidateAuthConfig(Beetle.API); err != nil {
// 		return fmt.Errorf("API auth validation failed: %w", err)
// 	}
//
// 	if err := ValidateAuthConfig(ApiConfig{
// 		Username: Tumblebug.API.Username,
// 		Password: Tumblebug.API.Password,
// 	}); err != nil {
// 		return fmt.Errorf("Tumblebug auth validation failed: %w", err)
// 	}
//
// 	// Validate required settings
// 	if Beetle.API.Allow.Origins == "" {
// 		return errors.New("CORS origins must be configured")
// 	}
//
// 	// Validate Tumblebug endpoint connectivity
// 	if err := validateEndpointConnectivity(Beetle.Tumblebug.Endpoint); err != nil {
// 		return fmt.Errorf("Tumblebug endpoint validation failed: %w", err)
// 	}
//
// 	// Validate file system permissions
// 	if err := validateFileSystemPermissions(); err != nil {
// 		return fmt.Errorf("file system validation failed: %w", err)
// 	}
//
// 	return nil
// }

// TODO: Implement endpoint connectivity validation
// validateEndpointConnectivity checks if the given endpoint is reachable
// func validateEndpointConnectivity(endpoint string) error {
// 	// Implement HTTP connectivity check
// 	// Check if endpoint responds within reasonable timeout
// 	// Validate SSL/TLS configuration if HTTPS
// 	return nil
// }

// TODO: Implement file system permissions validation
// validateFileSystemPermissions checks required directory and file permissions
// func validateFileSystemPermissions() error {
// 	// Check if log directory is writable
// 	// Check if database directory is accessible
// 	// Validate configuration file permissions
// 	return nil
// }
